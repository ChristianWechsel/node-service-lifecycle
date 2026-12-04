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

`StartUp` calls the factory first, then runs registered handlers sequentially in registration order. Each handler receives the objects returned by the factory. Use handlers for startup steps that need those objects, such as connecting dependent services or completing initialization:

```ts
import { StartUp } from "@christian-wechsel/node-service-lifecycle";

const startup = new StartUp(health, async () => {
   const database = await connectToDatabase();
   return { database };
});

startup.registerHandler(async ({ database }) => {
   await database.runMigrations();
});

await startup.start();
app.listen(port);
```

`start()` marks the service as `ok` after the factory and all handlers complete successfully, and returns the objects created and returned by the factory. If the factory or a handler rejects, remaining handlers are skipped, the service is marked `not-ok`, and `start()` rejects with that error. Handle the rejection in the application startup flow; do not start serving requests unless `start()` completes successfully.

## Using Shutdown

`Shutdown` runs registered handlers sequentially in the order they were registered with `registerHandler(...)`. Each handler is awaited before the next one starts, so registration order implicitly defines the shutdown sequence. Use this ordering when cleanup steps depend on one another. For example, stop a consumer before closing the database connection it uses:

```ts
import { Shutdown } from "@christian-wechsel/node-service-lifecycle";

const shutdown = new Shutdown(health);
shutdown.addLogger(logger);

shutdown.registerHandler(async ({ logger }) => {
   logger?.info("Stopping consumer");
   await consumer.stop();
});

shutdown.registerHandler(async ({ logger }) => {
   logger?.info("Closing database connection");
   await database.close();
});

shutdown.registerShutdownAtProcess();
```

Each handler receives an object containing the received `signal` (`SIGTERM` or `SIGINT`) and the configured `logger`, if one was added with `addLogger(...)`. The logger is optional, so handlers should account for it being `undefined`. `registerShutdownAtProcess()` installs listeners for both signals. On the first signal, `Shutdown` marks the service as `not-ok`, awaits the handlers in registration order, and then exits. If a handler rejects, later handlers are skipped and the process exits with code `1`. Additional signals received while shutdown is in progress are logged when a logger is configured and do not start the handlers again.

---

## License

[MIT](LICENSE)
