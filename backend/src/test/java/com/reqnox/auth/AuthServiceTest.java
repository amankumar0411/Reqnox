package com.reqnox.auth;

import com.reqnox.auth.dto.LoginRequest;
import com.reqnox.auth.dto.RegisterRequest;
import com.reqnox.auth.entity.ClientType;
import com.reqnox.auth.service.AuthService;
import com.reqnox.auth.service.PasswordResetService;
import com.reqnox.auth.service.RefreshTokenService;
import com.reqnox.exception.DuplicateResourceException;
import com.reqnox.security.JwtService;
import com.reqnox.security.UserPrincipal;
import com.reqnox.settings.service.UserSettingsService;
import com.reqnox.user.entity.AccountStatus;
import com.reqnox.user.entity.RoleEntity;
import com.reqnox.user.entity.RoleName;
import com.reqnox.user.entity.User;
import com.reqnox.user.repository.RoleRepository;
import com.reqnox.user.repository.UserRepository;
import com.reqnox.user.service.UserService;
import com.reqnox.workspace.service.WorkspaceService;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.time.Instant;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class AuthServiceTest {

    @Mock private UserRepository userRepository;
    @Mock private RoleRepository roleRepository;
    @Mock private UserService userService;
    @Mock private UserSettingsService userSettingsService;
    @Mock private WorkspaceService workspaceService;
    @Mock private PasswordEncoder passwordEncoder;
    @Mock private AuthenticationManager authenticationManager;
    @Mock private JwtService jwtService;
    @Mock private RefreshTokenService refreshTokenService;
    @Mock private PasswordResetService passwordResetService;

    @InjectMocks
    private AuthService authService;

    @Test
    void registerShouldAssignUserRoleCreateDefaultsAndIssueTokens() {
        RoleEntity userRole = RoleEntity.builder().id(UUID.randomUUID()).name(RoleName.USER).build();
        when(userRepository.existsByEmailIgnoreCase("aman@reqnox.io")).thenReturn(false);
        when(roleRepository.findByName(RoleName.USER)).thenReturn(Optional.of(userRole));
        when(passwordEncoder.encode("StrongPass!2026")).thenReturn("$2a$10$encodedHash");
        when(userRepository.saveAndFlush(any(User.class))).thenAnswer(inv -> {
            User u = inv.getArgument(0);
            u.setId(UUID.randomUUID());
            u.setCreatedAt(Instant.now());
            u.setUpdatedAt(Instant.now());
            return u;
        });
        when(jwtService.generateAccessToken(any(User.class))).thenReturn("access-jwt");
        when(refreshTokenService.createRefreshToken(any(User.class), any(ClientType.class))).thenReturn("raw-refresh");
        when(jwtService.getAccessTokenExpirationSeconds()).thenReturn(900L);

        AuthService.AuthSessionResult result = authService.register(
            new RegisterRequest("  Aman Sharma  ", "AMAN@Reqnox.IO", "StrongPass!2026", ClientType.EXTENSION),
            ClientType.EXTENSION
        );

        ArgumentCaptor<User> captor = ArgumentCaptor.forClass(User.class);
        verify(userRepository).saveAndFlush(captor.capture());
        verify(userSettingsService).createDefaultsForUser(any(User.class));
        verify(workspaceService).createDefaultPersonalWorkspace(any(User.class));

        assertThat(captor.getValue().getEmail()).isEqualTo("aman@reqnox.io");
        assertThat(captor.getValue().getPasswordHash()).isEqualTo("$2a$10$encodedHash");
        assertThat(result.response().user().roles()).containsExactly("USER");
        assertThat(result.response().refreshToken()).isEqualTo("raw-refresh");
    }

    @Test
    void registerShouldRejectDuplicateEmail() {
        when(userRepository.existsByEmailIgnoreCase("dup@reqnox.io")).thenReturn(true);

        assertThatThrownBy(() -> authService.register(
            new RegisterRequest("User", "dup@reqnox.io", "StrongPass!2026", ClientType.EXTENSION),
            ClientType.EXTENSION
        )).isInstanceOf(DuplicateResourceException.class);
    }

    @Test
    void loginWebClientShouldOmitRefreshTokenFromJsonBody() {
        UUID userId = UUID.randomUUID();
        User user = User.builder()
            .id(userId)
            .fullName("Aman")
            .email("aman@reqnox.io")
            .passwordHash("$2a$10$hash")
            .accountStatus(AccountStatus.ACTIVE)
            .roles(Set.of(RoleEntity.builder().id(UUID.randomUUID()).name(RoleName.USER).build()))
            .build();
        UserPrincipal principal = new UserPrincipal(user);

        when(authenticationManager.authenticate(any(UsernamePasswordAuthenticationToken.class)))
            .thenReturn(new UsernamePasswordAuthenticationToken(principal, null, principal.getAuthorities()));
        when(userService.findEntityWithRolesById(userId)).thenReturn(user);
        when(jwtService.generateAccessToken(user)).thenReturn("access-jwt");
        when(refreshTokenService.createRefreshToken(user, ClientType.WEB)).thenReturn("raw-refresh");
        when(jwtService.getAccessTokenExpirationSeconds()).thenReturn(900L);

        AuthService.AuthSessionResult result = authService.login(
            new LoginRequest("aman@reqnox.io", "StrongPass!2026", ClientType.WEB),
            ClientType.WEB
        );

        assertThat(result.response().accessToken()).isEqualTo("access-jwt");
        assertThat(result.response().refreshToken()).isNull();
        assertThat(result.rawRefreshToken()).isEqualTo("raw-refresh");
    }
}
