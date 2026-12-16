import { App, RegisterApp } from "@hotbunny/hackhub-content-sdk";
import app from "./pages/app.html";
import { getEnterpriseRuntime } from "../enterprise/runtime.js";

abstract class HackPayDesktopApp extends App {
  Icon = "💳";
  HTML = app;
  DefaultSize = { width: 640, height: 460 };
  MinSize = { width: 420, height: 300 };
  Unlocked = true;
}

@RegisterApp
export class HackPaySentinel extends HackPayDesktopApp {
  AppName = "HackPay Sentinel";
  Title = "HackPay Sentinel — SIEM & SOC";
  Exports = {
    getAppData: () => getEnterpriseRuntime().getSentinelData({ compact: true }),
    runAppAction: () => getEnterpriseRuntime().runDailyOperations(),
    getAppProfile: () => ({
      title: "HackPay Sentinel",
      subtitle: "Security operations, incidents and evidence correlation",
      sections: ["status", "events", "alerts", "incidents", "query"],
      actionLabel: "Run authorized daily checks",
    }),
  };
}

@RegisterApp
export class HackPayNetworkManager extends HackPayDesktopApp {
  AppName = "HackPay Network Manager";
  Title = "HackPay Network Manager";
  Exports = {
    getAppData: () =>
      getEnterpriseRuntime().getNetworkManagerData({ compact: true }),
    getAppProfile: () => ({
      title: "HackPay Network Manager",
      subtitle: "Service topology, zones, dependencies and capacity",
      sections: ["services", "topology", "exchanges", "policies", "firewall"],
    }),
  };
}

@RegisterApp
export class HackPayFinancialOperations extends HackPayDesktopApp {
  AppName = "HackPay Financial Operations";
  Title = "HackPay Financial Operations";
  Exports = {
    getAppData: () =>
      getEnterpriseRuntime().getFinancialOperationsData({ compact: true }),
    getAppProfile: () => ({
      title: "HackPay Financial Operations",
      subtitle: "Ledger, treasury, liquidity, budgets and settlements",
      sections: ["payments", "ledger", "treasury", "budgets", "settlements"],
    }),
  };
}

@RegisterApp
export class HackPayIdentityManager extends HackPayDesktopApp {
  AppName = "HackPay Identity Manager";
  Title = "HackPay Identity Manager";
  Exports = {
    getAppData: () =>
      getEnterpriseRuntime().getIdentityPortal("hackpay-local-admin"),
    getAppProfile: () => ({
      title: "HackPay Identity Manager",
      subtitle: "Authorized identities, sessions, policies and key versions",
      sections: ["identities", "sessions", "policies"],
    }),
  };
}

@RegisterApp
export class HackPayForensics extends HackPayDesktopApp {
  AppName = "HackPay Forensics";
  Title = "HackPay Forensics";
  Exports = {
    getAppData: () =>
      getEnterpriseRuntime().getForensicsData({ compact: true }),
    getAppProfile: () => ({
      title: "HackPay Forensics Workbench",
      subtitle: "Evidence integrity, event timelines and investigation cases",
      sections: ["cases", "events", "incidents", "eventQuery"],
    }),
  };
}

@RegisterApp
export class HackPayAdministration extends HackPayDesktopApp {
  AppName = "HackPay Administration";
  Title = "HackPay Administration";
  Exports = {
    getAppData: () => getEnterpriseRuntime().getAdminPortal(),
    runAppAction: () => getEnterpriseRuntime().runDailyOperations(),
    getAppProfile: () => ({
      title: "HackPay Enterprise Control",
      subtitle: "Company state, budgets, maintenance and integration mode",
      sections: [
        "services",
        "employees",
        "maintenance",
        "economy",
        "integration",
      ],
      actionLabel: "Run authorized enterprise checks",
    }),
  };
}

@RegisterApp
export class HackPayServiceDesk extends HackPayDesktopApp {
  AppName = "HackPay Service Desk";
  Title = "HackPay Service Desk";
  Exports = {
    getAppData: () => getEnterpriseRuntime().getSupportPortal(),
    getAppProfile: () => ({
      title: "HackPay Service Desk",
      subtitle: "Support tickets, ownership and operational follow-up",
      sections: ["tickets", "employees"],
    }),
  };
}
