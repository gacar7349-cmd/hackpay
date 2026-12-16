import { PhoneApp, RegisterPhoneApp } from "@hotbunny/hackhub-content-sdk";
import mobile from "./pages/mobile.html";
import { getEnterpriseRuntime } from "../enterprise/runtime.js";

abstract class HackPayPhoneApp extends PhoneApp {
  Icon = "💳";
  HTML = mobile;
  FullScreen = false;
  StatusBar = "dark" as const;
}

@RegisterPhoneApp
export class HackPayWallet extends HackPayPhoneApp {
  AppName = "HackPay Wallet";
  Title = "HackPay Wallet";
  Exports = { getMobileData: () => getEnterpriseRuntime().getCheckoutPortal() };
}

@RegisterPhoneApp
export class HackPayAuthenticator extends HackPayPhoneApp {
  AppName = "HackPay Authenticator";
  Title = "HackPay Authenticator";
  Exports = { getMobileData: () => getEnterpriseRuntime().getIdentityPortal() };
}

@RegisterPhoneApp
export class HackPaySecurityMobile extends HackPayPhoneApp {
  AppName = "HackPay Security Mobile";
  Title = "HackPay Security Mobile";
  Exports = {
    getMobileData: () =>
      getEnterpriseRuntime().getSentinelData({ compact: true }),
  };
}
