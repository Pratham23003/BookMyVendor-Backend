import http, { type Server } from 'node:http';
import { app } from './app.js';
import { disconnectDatabase } from './config/database.js';
import { env } from './config/env.js';
import { logger } from './config/logger.js';
import { bookingsRepository } from './modules/bookings/bookings.repository.js';
import { closeSocketServer, initSocketServer } from './realtime/socket.js';

let server: Server | undefined;
let expiryTimer: NodeJS.Timeout | undefined;
let expiryRunning = false;

function startExpirySweeper(): void {
  expiryTimer = setInterval(() => {
    if (expiryRunning) return;
    expiryRunning = true;
    void bookingsRepository
      .expireDueBookingsBatch()
      .then((count) => {
        if (count > 0) {
          logger.info('Expired due bookings in background sweep', { count });
        }
      })
      .catch((err) => {
        logger.warn('Background booking expiry sweep failed', {
          error: err instanceof Error ? err.message : String(err),
        });
      })
      .finally(() => {
        expiryRunning = false;
      });
  }, 60_000);
  expiryTimer.unref();
}

function startServer(): void {
  const httpServer = http.createServer(app);
  initSocketServer(httpServer);
  server = httpServer.listen(env.PORT, () => {
    startExpirySweeper();
    logger.info(`BookMyVendor API server started`, {
      port: env.PORT,
      environment: env.NODE_ENV,
      healthUrl: `http://localhost:${env.PORT}/api/v1/health`,
      docsUrl: `http://localhost:${env.PORT}/api-docs`,
    });
  });
}

async function shutdown(signal: string): Promise<void> {
  logger.info(`Received ${signal}. Starting graceful shutdown...`);

  if (expiryTimer) {
    clearInterval(expiryTimer);
    expiryTimer = undefined;
  }

  await closeSocketServer();

  if (server && server.listening) {
    await new Promise<void>((resolve, reject) => {
      server?.close((err) => {
        if (err) {
          reject(err);
          return;
        }
        resolve();
      });
    });
    logger.info('HTTP server closed');
  }

  await disconnectDatabase();
  process.exit(0);
}

process.on('SIGINT', () => {
  void shutdown('SIGINT');
});

process.on('SIGTERM', () => {
  void shutdown('SIGTERM');
});

process.on('unhandledRejection', (reason) => {
  logger.error('Unhandled promise rejection', {
    reason: reason instanceof Error ? reason.message : String(reason),
  });
});

process.on('uncaughtException', (err) => {
  logger.error('Uncaught exception; shutting down', {
    error: err.message,
    stack: err.stack,
  });
  void shutdown('uncaughtException');
});

startServer();
