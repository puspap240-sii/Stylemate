# Risk Assessment

| Risk | Impact | Mitigation |
| --- | --- | --- |
| Weak or reused session secret | Account sessions could be forged. | Use the built-in key only for local development; require a unique 32-character production secret. |
| Malicious or oversized image upload | Storage exhaustion or unsafe content. | Limit request size, validate MIME and file signatures, and generate filenames. |
| Cross-user data access | Private wardrobe or saved content could leak. | Scope every write/read to the authenticated user and use ownership checks. |
| Local disk loss | Uploaded photos may be lost during deployment changes. | Back up the uploads directory or move to managed object storage before production. |
| Weather data is static | Dashboard weather can be inaccurate. | Label it as contextual sample data until a provider is configured. |
| In-memory rate limits | Limits reset on restart and are not shared across instances. | Use a shared store if the API scales beyond one instance. |
