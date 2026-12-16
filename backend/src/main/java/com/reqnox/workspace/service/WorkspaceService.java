package com.reqnox.workspace.service;

import com.reqnox.exception.BadRequestException;
import com.reqnox.exception.ResourceNotFoundException;
import com.reqnox.user.entity.User;
import com.reqnox.user.service.UserService;
import com.reqnox.workspace.dto.CreateWorkspaceRequest;
import com.reqnox.workspace.dto.UpdateWorkspaceRequest;
import com.reqnox.workspace.dto.WorkspaceResponse;
import com.reqnox.workspace.entity.Workspace;
import com.reqnox.workspace.repository.WorkspaceRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.UUID;

/**
 * Manages user workspaces and enforces strict workspace ownership boundaries.
 */
@Service
@RequiredArgsConstructor
public class WorkspaceService {

    private final WorkspaceRepository workspaceRepository;
    private final UserService userService;

    @Transactional
    public Workspace createDefaultPersonalWorkspace(User owner) {
        Workspace workspace = Workspace.builder()
            .owner(owner)
            .name("Personal Workspace")
            .description("Default personal workspace")
            .personal(true)
            .build();
        return workspaceRepository.save(workspace);
    }

    @Transactional(readOnly = true)
    public List<WorkspaceResponse> listWorkspaces(UUID userId) {
        return workspaceRepository.findAllByOwnerIdOrderByPersonalDescCreatedAtAsc(userId).stream()
            .map(WorkspaceResponse::from)
            .toList();
    }

    @Transactional(readOnly = true)
    public WorkspaceResponse getWorkspace(UUID workspaceId, UUID userId) {
        return WorkspaceResponse.from(requireOwnedWorkspace(workspaceId, userId));
    }

    @Transactional
    public WorkspaceResponse createWorkspace(UUID userId, CreateWorkspaceRequest request) {
        User owner = userService.findEntityById(userId);
        Workspace workspace = Workspace.builder()
            .owner(owner)
            .name(request.name().trim())
            .description(request.description() != null ? request.description().trim() : null)
            .personal(false)
            .build();
        return WorkspaceResponse.from(workspaceRepository.save(workspace));
    }

    @Transactional
    public WorkspaceResponse updateWorkspace(UUID workspaceId, UUID userId, UpdateWorkspaceRequest request) {
        Workspace workspace = requireOwnedWorkspace(workspaceId, userId);
        if (request.name() != null && !request.name().isBlank()) {
            workspace.setName(request.name().trim());
        }
        if (request.description() != null) {
            workspace.setDescription(request.description().trim());
        }
        return WorkspaceResponse.from(workspaceRepository.save(workspace));
    }

    @Transactional
    public void deleteWorkspace(UUID workspaceId, UUID userId) {
        Workspace workspace = requireOwnedWorkspace(workspaceId, userId);
        if (workspace.isPersonal()) {
            throw new BadRequestException("CANNOT_DELETE_PERSONAL_WORKSPACE", "Personal default workspace cannot be deleted");
        }
        workspaceRepository.delete(workspace);
    }

    @Transactional(readOnly = true)
    public Workspace requireOwnedWorkspace(UUID workspaceId, UUID userId) {
        return workspaceRepository.findByIdAndOwnerId(workspaceId, userId)
            .orElseThrow(() -> new ResourceNotFoundException("Workspace not found"));
    }

    @Transactional(readOnly = true)
    public void verifyOptionalOwnedWorkspace(UUID workspaceId, UUID userId) {
        if (workspaceId != null) {
            requireOwnedWorkspace(workspaceId, userId);
        }
    }

    @Transactional
    public Workspace resolveWorkspaceOrPersonal(UUID workspaceId, UUID userId) {
        if (workspaceId != null) {
            return requireOwnedWorkspace(workspaceId, userId);
        }
        return workspaceRepository.findFirstByOwnerIdAndPersonalTrue(userId)
            .orElseGet(() -> createDefaultPersonalWorkspace(userService.findEntityById(userId)));
    }
}
