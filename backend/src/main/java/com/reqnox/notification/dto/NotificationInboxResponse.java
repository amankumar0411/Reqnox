package com.reqnox.notification.dto;

import com.reqnox.common.dto.PagedResponse;
import io.swagger.v3.oas.annotations.media.Schema;

@Schema(description = "Paginated in-app notifications with unread badge count")
public record NotificationInboxResponse(
    long unreadCount,
    PagedResponse<NotificationResponse> notifications
) {
}
