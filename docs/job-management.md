# Virtual job management

`VirtualJobManager` stores scheduling metadata for once, periodic and event
jobs. A job has an owner, capabilities, optional operation, next run, runtime
budget, run count, expiry and bounded failure history.

Supported states are scheduled, running, paused, completed, failed, cancelled,
restored and expired. `PlayerJobScheduler` only creates and advances these
records. It never evaluates source strings, calls `eval`, starts an OS process
or executes arbitrary player code inside the mod.

The manager retains at most 250 jobs globally and applies per-player limits via
the capability profile. A due job is returned to a trusted caller as metadata;
the caller must explicitly complete or fail it. Periodic jobs receive a new
future due time only after a successful bounded completion.
