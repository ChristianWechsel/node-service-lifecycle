# Node Service Lifecycle

## Using Health

`Health` provides a status for an application and can run asynchronous checks whenever the status is requested. Create one instance during application startup, register checks for dependencies that matter to your service, and expose its status through your server's health endpoint.

```ts
import express from "express";
import { Health } from "@christian-wechsel/node-service-lifecycle";

const app = express();
const health = new Health();

health.addChecks(async () => {
   // Return true when the dependency is reachable and usable.
   return database.ping();
});

app.get("/health", async (_req, res) => {
   const status = await health.getStatus();
   res.status(status === "ok" ? 200 : 503);
   res.json({ status });
});
```

The endpoint responds with `200` and `{ "status": "ok" }` when healthy, or `503` and `{ "status": "not-ok" }` when unhealthy. `getStatus()` runs all registered checks on every request. With no checks registered, the initial status is `ok`. A check should resolve to `false` when its dependency is unhealthy; if a check rejects, `getStatus()` rejects as well, so handle that error in your server according to your Express version and error-handling setup.

A failed check changes the status to `not-ok`; once all registered checks succeed, the status automatically returns to `ok`. When no checks are registered, `getStatus()` leaves a status set manually with `health.setStatus(...)` unchanged. You can also register a callback with `health.onStatusChange(...)` and append/read diagnostic entries with `health.addLog(...)` and `health.getLog()`.

## Using Startup

`StartUp` runs registered handlers sequentially in registration order, then calls the factory and returns the objects it creates. Each handler receives the configured `logger`. Use handlers for startup steps that must complete before creating or returning the application objects:

```ts
import { StartUp } from "@christian-wechsel/node-service-lifecycle";

const startup = new StartUp(logger, health, async () => {
   const database = await connectToDatabase();
   return { database };
});

startup.registerHandler(async ({ logger }) => {
   logger.info("Preparing application");
   await runMigrations();
});

const services = await startup.start();
if (services) {
   app.listen(port);
}
```

`start()` marks the service as `ok` after the handlers and factory complete successfully, and resolves to the factory result. If a handler or the factory rejects, later handlers are skipped as applicable, the service is marked `not-ok`, and the error is logged. In that case `start()` resolves to `undefined`, so check its result before using the created objects.

## Using Shutdown

`Shutdown` runs registered handlers sequentially in the order they were registered with `registerHandler(...)`. Each handler is awaited before the next one starts, so registration order implicitly defines the shutdown sequence. Use this ordering when cleanup steps depend on one another. For example, stop a consumer before closing the database connection it uses:

```ts
import { Shutdown } from "@christian-wechsel/node-service-lifecycle";

const shutdown = new Shutdown(logger, health);

shutdown.registerHandler(async ({ logger }) => {
   logger.info("Stopping consumer");
   await consumer.stop();
});

shutdown.registerHandler(async ({ logger }) => {
   logger.info("Closing database connection");
   await database.close();
});

shutdown.registerShutdownAtProcess();
```

Each handler receives an object containing the received `signal` (`SIGTERM` or `SIGINT`) and the configured `logger`. `registerShutdownAtProcess()` installs listeners for both signals. On the first signal, `Shutdown` marks the service as `not-ok`, awaits the handlers in registration order, and then exits. If a handler rejects, later handlers are skipped and the process exits with code `1`. Additional signals received while shutdown is in progress are logged and do not start the handlers again.

---

## License

[MIT](LICENSE)
