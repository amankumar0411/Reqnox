package com.reqnox.environment.service;

import com.reqnox.environment.dto.CreateEnvironmentRequest;
import com.reqnox.environment.dto.EnvironmentResponse;
import com.reqnox.environment.dto.EnvironmentVariableResponse;
import com.reqnox.environment.dto.UpdateEnvironmentRequest;
import com.reqnox.environment.dto.UpdateVariableRequest;
import com.reqnox.environment.dto.VariableInputRequest;
import com.reqnox.environment.entity.Environment;
import com.reqnox.environment.entity.EnvironmentType;
import com.reqnox.environment.entity.EnvironmentVariable;
import com.reqnox.environment.repository.EnvironmentRepository;
import com.reqnox.environment.repository.EnvironmentVariableRepository;
import com.reqnox.exception.DuplicateResourceException;
import com.reqnox.exception.ResourceNotFoundException;
import com.reqnox.user.entity.User;
import com.reqnox.user.service.UserService;
import com.reqnox.util.AppUtils;
import com.reqnox.util.CryptoService;
import com.reqnox.workspace.entity.Workspace;
import com.reqnox.workspace.service.WorkspaceService;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Manages environments, AES-GCM encrypted secret variables, and variable substitution.
 */
@Service
@RequiredArgsConstructor
public class EnvironmentService {

    private static final Pattern PLACEHOLDER_PATTERN = Pattern.compile("\\{\\{\\s*([A-Za-z0-9_.-]+)\\s*}}");

    private final EnvironmentRepository environmentRepository;
    private final EnvironmentVariableRepository variableRepository;
    private final WorkspaceService workspaceService;
    private final UserService userService;
    private final CryptoService cryptoService;

    @Transactional(readOnly = true)
    public List<EnvironmentResponse> listEnvironments(UUID userId, UUID workspaceId) {
        List<Environment> envs;
        if (workspaceId != null) {
            workspaceService.requireOwnedWorkspace(workspaceId, userId);
            envs = environmentRepository.findAllByWorkspaceIdAndOwnerIdOrderByCreatedAtDesc(workspaceId, userId);
        } else {
            envs = environmentRepository.findAllByOwnerIdOrderByCreatedAtDesc(userId);
        }
        return envs.stream().map(EnvironmentResponse::from).toList();
    }

    @Transactional(readOnly = true)
    public EnvironmentResponse getEnvironment(UUID environmentId, UUID userId) {
        return EnvironmentResponse.from(requireOwnedEnvironment(environmentId, userId));
    }

    @Transactional
    public EnvironmentResponse createEnvironment(UUID userId, CreateEnvironmentRequest request) {
        User owner = userService.findEntityById(userId);
        Workspace workspace = workspaceService.resolveWorkspaceOrPersonal(request.workspaceId(), userId);

        Environment environment = Environment.builder()
            .workspace(workspace)
            .owner(owner)
            .name(request.name().trim())
            .envType(request.envType() != null ? request.envType() : EnvironmentType.CUSTOM)
            .description(request.description() != null ? request.description().trim() : null)
            .build();

        if (request.variables() != null) {
            for (VariableInputRequest varReq : request.variables()) {
                EnvironmentVariable var = buildVariable(environment, varReq);
                environment.getVariables().add(var);
            }
        }

        return EnvironmentResponse.from(environmentRepository.save(environment));
    }

    @Transactional
    public EnvironmentResponse updateEnvironment(UUID environmentId, UUID userId, UpdateEnvironmentRequest request) {
        Environment environment = requireOwnedEnvironment(environmentId, userId);
        AppUtils.applyIfNotBlank(request.name(), environment::setName);
        AppUtils.applyIfNotNull(request.envType(), environment::setEnvType);
        if (request.description() != null) {
            environment.setDescription(request.description().trim());
        }
        return EnvironmentResponse.from(environmentRepository.save(environment));
    }

    @Transactional
    public void deleteEnvironment(UUID environmentId, UUID userId) {
        Environment environment = requireOwnedEnvironment(environmentId, userId);
        environmentRepository.delete(environment);
    }

    @Transactional
    public EnvironmentResponse duplicateEnvironment(UUID environmentId, UUID userId) {
        Environment source = requireOwnedEnvironment(environmentId, userId);
        Environment copy = Environment.builder()
            .workspace(source.getWorkspace())
            .owner(source.getOwner())
            .name(source.getName() + " (Copy)")
            .envType(source.getEnvType())
            .description(source.getDescription())
            .build();

        for (EnvironmentVariable srcVar : source.getVariables()) {
            String rawVal = readRawValue(srcVar);
            EnvironmentVariable copiedVar = EnvironmentVariable.builder()
                .environment(copy)
                .varKey(srcVar.getVarKey())
                .enabled(srcVar.isEnabled())
                .build();
            applyValue(copiedVar, rawVal, srcVar.isSecret());
            copy.getVariables().add(copiedVar);
        }

        return EnvironmentResponse.from(environmentRepository.save(copy));
    }

    @Transactional
    public EnvironmentVariableResponse addVariable(UUID environmentId, UUID userId, VariableInputRequest request) {
        Environment environment = requireOwnedEnvironment(environmentId, userId);
        requireUniqueVarKey(environmentId, request.key().trim());
        EnvironmentVariable variable = buildVariable(environment, request);
        return EnvironmentVariableResponse.from(variableRepository.save(variable));
    }

    @Transactional
    public EnvironmentVariableResponse updateVariable(
        UUID environmentId,
        UUID variableId,
        UUID userId,
        UpdateVariableRequest request
    ) {
        requireOwnedEnvironment(environmentId, userId);
        EnvironmentVariable variable = requireOwnedVariable(variableId, environmentId);

        if (request.key() != null && !request.key().isBlank()) {
            String newKey = request.key().trim();
            if (!newKey.equals(variable.getVarKey())) {
                requireUniqueVarKey(environmentId, newKey);
            }
            variable.setVarKey(newKey);
        }

        boolean targetSecret = request.secret() != null ? request.secret() : variable.isSecret();
        String effectiveRawValue = request.value() != null ? request.value() : readRawValue(variable);
        applyValue(variable, effectiveRawValue, targetSecret);
        AppUtils.applyIfNotNull(request.enabled(), variable::setEnabled);

        return EnvironmentVariableResponse.from(variableRepository.save(variable));
    }

    @Transactional
    public void deleteVariable(UUID environmentId, UUID variableId, UUID userId) {
        requireOwnedEnvironment(environmentId, userId);
        variableRepository.delete(requireOwnedVariable(variableId, environmentId));
    }

    @Transactional(readOnly = true)
    public Environment requireOwnedEnvironment(UUID environmentId, UUID userId) {
        return environmentRepository.findByIdAndOwnerId(environmentId, userId)
            .orElseThrow(() -> new ResourceNotFoundException("Environment not found"));
    }

    /**
     * Resolves enabled variables (decrypting secrets in-memory solely for request execution).
     */
    @Transactional(readOnly = true)
    public Map<String, String> resolveVariablesMap(UUID environmentId, UUID userId) {
        if (environmentId == null) {
            return Map.of();
        }
        Environment environment = requireOwnedEnvironment(environmentId, userId);
        Map<String, String> resolved = new LinkedHashMap<>();
        for (EnvironmentVariable var : environment.getVariables()) {
            if (var.isEnabled()) {
                resolved.put(var.getVarKey(), readRawValue(var));
            }
        }
        return resolved;
    }

    /**
     * Substitutes {@code {{variable_name}}} placeholders using the resolved variable map.
     */
    public String substitute(String template, Map<String, String> variables) {
        if (template == null || template.isEmpty() || variables == null || variables.isEmpty()) {
            return template;
        }
        Matcher matcher = PLACEHOLDER_PATTERN.matcher(template);
        StringBuilder out = new StringBuilder();
        while (matcher.find()) {
            String key = matcher.group(1);
            String replacement = variables.get(key);
            if (replacement != null) {
                matcher.appendReplacement(out, Matcher.quoteReplacement(replacement));
            } else {
                matcher.appendReplacement(out, Matcher.quoteReplacement(matcher.group(0)));
            }
        }
        matcher.appendTail(out);
        return out.toString();
    }

    private EnvironmentVariable buildVariable(Environment environment, VariableInputRequest request) {
        boolean isSecret = Boolean.TRUE.equals(request.secret());
        boolean isEnabled = request.enabled() == null || request.enabled();
        String rawValue = request.value() != null ? request.value() : "";

        EnvironmentVariable variable = EnvironmentVariable.builder()
            .environment(environment)
            .varKey(request.key().trim())
            .enabled(isEnabled)
            .build();
        applyValue(variable, rawValue, isSecret);
        return variable;
    }

    private EnvironmentVariable requireOwnedVariable(UUID variableId, UUID environmentId) {
        return variableRepository.findByIdAndEnvironmentId(variableId, environmentId)
            .orElseThrow(() -> new ResourceNotFoundException("Environment variable not found"));
    }

    private void requireUniqueVarKey(UUID environmentId, String key) {
        if (variableRepository.existsByEnvironmentIdAndVarKey(environmentId, key)) {
            throw new DuplicateResourceException("VARIABLE_EXISTS", "Variable '" + key + "' already exists in environment");
        }
    }

    private String readRawValue(EnvironmentVariable variable) {
        if (variable.isSecret()) {
            return variable.getEncryptedValue() != null ? cryptoService.decrypt(variable.getEncryptedValue()) : "";
        }
        return variable.getVarValue() != null ? variable.getVarValue() : "";
    }

    private void applyValue(EnvironmentVariable variable, String rawValue, boolean isSecret) {
        variable.setSecret(isSecret);
        if (isSecret) {
            variable.setVarValue(null);
            variable.setEncryptedValue(cryptoService.encrypt(rawValue));
        } else {
            variable.setEncryptedValue(null);
            variable.setVarValue(rawValue);
        }
    }
}
