import { RegisterWebsite, Website } from "@hotbunny/hackhub-content-sdk";
import portal from "./pages/portal.html";
import developer from "./pages/developer.html";
import { getEnterpriseRuntime } from "../enterprise/runtime.js";

@RegisterWebsite
export class MerchantPortal extends Website {
  SiteName = "HackPay Merchant Portal";
  Host = "merchant.hackpay.test";
  Icon = "💳";
  Pages = [{ path: "/", title: "Merchant Portal", html: portal }];
  Exports = {
    getPortalData: () => getEnterpriseRuntime().getMerchantPortal(),
    rotateMerchantKey: () => {
      const merchant = getEnterpriseRuntime().getMerchantPortal().merchant;
      return merchant
        ? getEnterpriseRuntime().rotateMerchantKey(merchant.merchantId)
        : { error: "No merchant" };
    },
  };
}

@RegisterWebsite
export class DeveloperPortal extends Website {
  SiteName = "HackPay Developer Portal";
  Host = "developer.hackpay.test";
  Icon = "🧩";
  Pages = [{ path: "/", title: "Developer Portal", html: developer }];
  Exports = {
    getDeveloperDocs: () => getEnterpriseRuntime().getDeveloperPortal(),
  };
}

@RegisterWebsite
export class EmployeeIntranet extends Website {
  SiteName = "HackPay Employee Intranet";
  Host = "intranet.hackpay.test";
  Icon = "🏢";
  Pages = [{ path: "/", title: "Employee Intranet", html: portal }];
  Exports = {
    getPortalData: () => getEnterpriseRuntime().getEmployeeIntranet(),
  };
}

@RegisterWebsite
export class IdentityPortal extends Website {
  SiteName = "HackPay Identity Management";
  Host = "identity.hackpay.test";
  Icon = "🔐";
  Pages = [{ path: "/", title: "Identity Management", html: portal }];
  Exports = { getPortalData: () => getEnterpriseRuntime().getIdentityPortal() };
}

@RegisterWebsite
export class SupportPortal extends Website {
  SiteName = "HackPay Support";
  Host = "support.hackpay.test";
  Icon = "🎫";
  Pages = [{ path: "/", title: "Support Desk", html: portal }];
  Exports = {
    getPortalData: () => getEnterpriseRuntime().getSupportPortal(),
    createTicket: () =>
      getEnterpriseRuntime().createTicket({
        title: "Player-submitted technical issue",
        category: "technical",
        priority: "P3",
        reporter: "player-demo",
        serviceId: "gateway",
      }),
  };
}

@RegisterWebsite
export class PublicStatusPortal extends Website {
  SiteName = "HackPay Status";
  Host = "status.hackpay.test";
  Icon = "📈";
  Popular = true;
  Pages = [{ path: "/", title: "Public Status", html: portal }];
  Exports = { getPortalData: () => getEnterpriseRuntime().getPublicStatus() };
}

@RegisterWebsite
export class AdminPortal extends Website {
  SiteName = "HackPay Administration";
  Host = "admin.hackpay.test";
  Icon = "⚙️";
  Pages = [{ path: "/", title: "Administration", html: portal }];
  Exports = {
    getPortalData: (adminKey?: string) =>
      getEnterpriseRuntime().getAdminPortal(adminKey),
  };
}

@RegisterWebsite
export class CheckoutPortal extends Website {
  SiteName = "HackPay Checkout";
  Host = "checkout.hackpay.test";
  Icon = "🧾";
  Pages = [{ path: "/", title: "Customer Checkout", html: portal }];
  Exports = { getPortalData: () => getEnterpriseRuntime().getCheckoutPortal() };
}
