package com.reqnox.auth.entity;

/**
 * Distinguishes dashboard browser sessions (HttpOnly cookie + CSRF) from Chrome extension / API clients.
 */
public enum ClientType {
    WEB,
    EXTENSION
}
