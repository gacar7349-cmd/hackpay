# Versioned virtual infrastructure

Enterprise services now track deployed version, previous version,
configuration version, deployment time, compatibility hints, integrity,
maintenance state and a bounded change history.

The registry supports controlled deploy, rollback, configuration update and
restart operations. Mesh synchronization updates availability and queue state
without falsely changing the configuration version. Service changes are
observable in Network Manager and the admin portal.

`VirtualAssetRegistry` provides isolated resources for gameplay: test services,
test identities, test payments, documents, software components, configuration
and integrity states. Each asset has an owner, zone, policy, dependencies,
lifecycle and allowed interactions. The dependency closure is used for
explainable impact analysis; assets never point at an authoritative bank
account.
