package com.reqnox.security;

import com.reqnox.exception.RateLimitExceededException;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.Semaphore;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * Thread-safe in-memory rate limiter and per-user concurrency guard.
 */
@Service
public class RateLimitService {

    private static final int MAX_TRACKED_KEYS = 20_000;

    private final Map<String, WindowCounter> windows = new ConcurrentHashMap<>();
    private final Map<String, Semaphore> concurrencyGuards = new ConcurrentHashMap<>();

    public void checkRateLimit(String bucketKey, int maxRequestsPerMinute) {
        if (windows.size() > MAX_TRACKED_KEYS) {
            pruneExpiredWindows();
        }
        long currentMinuteEpoch = Instant.now().getEpochSecond() / 60;
        WindowCounter counter = windows.compute(bucketKey, (key, existing) -> {
            if (existing == null || existing.minuteEpoch != currentMinuteEpoch) {
                return new WindowCounter(currentMinuteEpoch);
            }
            return existing;
        });

        if (counter.count.incrementAndGet() > maxRequestsPerMinute) {
            long secondsRemaining = 60 - (Instant.now().getEpochSecond() % 60);
            throw new RateLimitExceededException(
                "Rate limit exceeded. Please retry after " + secondsRemaining + " seconds.",
                Math.max(1, secondsRemaining)
            );
        }
    }

    public Semaphore acquireConcurrencySlot(String key, int maxConcurrent) {
        Semaphore semaphore = concurrencyGuards.computeIfAbsent(key, k -> new Semaphore(maxConcurrent));
        if (!semaphore.tryAcquire()) {
            throw new RateLimitExceededException(
                "Too many concurrent executions in progress. Please wait for an active request to finish.",
                5
            );
        }
        return semaphore;
    }

    private void pruneExpiredWindows() {
        long currentMinuteEpoch = Instant.now().getEpochSecond() / 60;
        windows.entrySet().removeIf(entry -> entry.getValue().minuteEpoch < currentMinuteEpoch);
    }

    private static final class WindowCounter {
        final long minuteEpoch;
        final AtomicInteger count = new AtomicInteger(0);

        WindowCounter(long minuteEpoch) {
            this.minuteEpoch = minuteEpoch;
        }
    }
}
