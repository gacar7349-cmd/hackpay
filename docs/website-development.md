# Website development

HackPay registers these SDK `Website` hosts:

| Host                     | Purpose                                    | Exposure            |
| ------------------------ | ------------------------------------------ | ------------------- |
| `merchant.hackpay.test`  | Merchant payments and key rotation         | merchant/admin view |
| `developer.hackpay.test` | API documentation and integration contract | public              |
| `intranet.hackpay.test`  | Employees, departments and maintenance     | internal simulation |
| `identity.hackpay.test`  | Identities, sessions and policies          | admin view          |
| `support.hackpay.test`   | Tickets and assignment workflow            | merchant/support    |
| `status.hackpay.test`    | Service status and maintenance             | public              |
| `admin.hackpay.test`     | Security and topology diagnostics          | admin only          |
| `checkout.hackpay.test`  | Checkout session view                      | buyer               |

Each website is a native SDK website registration with HTML pages and exported
functions. The exported functions call `EnterpriseRuntime`; they do not expose
the underlying runtime object to page JavaScript.

The pages are deliberately small and readable. A creator can replace the HTML
without changing payment logic. Any new action should call a narrow runtime
method, validate identity and preserve the existing public API semantics.

Manual in-game verification is still required: load the mod, resolve each
hostname, open it in the browser, and confirm the expected page and access
boundary. Website registration does not by itself create DNS records outside
the game's simulated network.
