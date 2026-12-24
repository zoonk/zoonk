# API

The same reads and suggestions, over HTTPS.

```text
https://api.zoonk.com/v1/companies/{company}
```

`{company}` is the name in your page's address: `acme` for `acme.zoonk.app`. After you change the address, the old name works too.

- [Everything it can do](/docs/tools)
- [OpenAPI document](/docs/openapi.json)

## Log in

It uses OAuth 2.1 with PKCE, and there are no API keys.

- **For your own scripts,** use the [command line](/docs/command-line). It logs in for you and answers in JSON.
- **For a tool other companies will use,** publish a [client metadata document](https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization/client-registration#client-id-metadata-documents) and send people to our sign-in. Its addresses are in [our metadata](https://api.zoonk.com/.well-known/oauth-authorization-server/v1/auth). Each person picks one company.

| Scope            | Allows                                           |
| ---------------- | ------------------------------------------------ |
| `brand:read`     | Reading the page, courses, customers and numbers |
| `brand:propose`  | Suggesting changes                               |
| `offline_access` | Staying connected                                |

An access token lasts an hour.

## Errors

```json
{ "error": { "code": "NOT_FOUND", "message": "Nothing of yours has that id." } }
```

| Status | Means                                                    |
| ------ | -------------------------------------------------------- |
| 400    | Something in the request is wrong. The message says what |
| 401    | The token ended. Log in again                            |
| 402    | The company has no active plan                           |
| 403    | The person's role, or the scopes, don't cover it         |
| 404    | Nothing of yours has that name or id                     |
| 429    | 50 suggestions already wait to be read                   |
