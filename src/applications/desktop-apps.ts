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
    getAppData: () => getEnterpriseRuntime().getSentinelData(),
    runAppAction: () => getEnterpriseRuntime().runDailyOperations(),
  };
}

@RegisterApp
export class HackPayNetworkManager extends HackPayDesktopApp {
  AppName = "HackPay Network Manager";
  Title = "HackPay Network Manager";
  Exports = {
    getAppData: () => getEnterpriseRuntime().getNetworkManagerData(),
  };
}

@RegisterApp
export class HackPayFinancialOperations extends HackPayDesktopApp {
  AppName = "HackPay Financial Operations";
  Title = "HackPay Financial Operations";
  Exports = {
    getAppData: () => getEnterpriseRuntime().getFinancialOperationsData(),
  };
}

@RegisterApp
export class HackPayForensics extends HackPayDesktopApp {
  AppName = "HackPay Forensics";
  Title = "HackPay Forensics";
  Exports = { getAppData: () => getEnterpriseRuntime().getForensicsData() };
}

@RegisterApp
export class HackPayAdministration extends HackPayDesktopApp {
  AppName = "HackPay Administration";
  Title = "HackPay Administration";
  Exports = {
    getAppData: () => getEnterpriseRuntime().getAdminPortal(),
    runAppAction: () => getEnterpriseRuntime().runDailyOperations(),
  };
}

@RegisterApp
export class HackPayServiceDesk extends HackPayDesktopApp {
  AppName = "HackPay Service Desk";
  Title = "HackPay Service Desk";
  Exports = { getAppData: () => getEnterpriseRuntime().getSupportPortal() };
}
