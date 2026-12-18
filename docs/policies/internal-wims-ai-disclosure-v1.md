> This is the concise internal-pilot notice seeded by migration 0129. It becomes available after the migration is applied; the full Terms and Privacy Notice remain separate work.

# Before using the WIMS AI assistant

The WIMS assistant is optional and read-only. AI answers can be wrong or incomplete; check cited WIMS records before acting. You can continue using WIMS without the assistant.

When you send a message, WIMS sends your question and selected help content and permission-scoped WIMS records to OpenRouter. OpenRouter selects a currently available free model and inference provider. The exact model, provider, and processing region are not fixed by WIMS and may vary between requests.

Each request asks OpenRouter to use only endpoints designated for zero data retention, deny endpoints that collect data, and disable provider fallbacks. OpenRouter says these settings restrict routing to eligible endpoints, but its designation reflects provider-published or provider-represented policies and is not a guarantee of provider compliance. The provider still receives and processes the request. OpenRouter's published terms allow limited retention for abuse detection or legal requirements and it may retain usage metadata.

WIMS logs request and usage metadata, not full prompts or answers by default. Your message and the selected WIMS records may contain internal operational information. Do not send passwords, credentials, or unrelated sensitive information.

Your acknowledgment of this notice is recorded with your account, this version, and the server-recorded time. For privacy questions, contact **dims@dyna-serv.com.ph**.

**Version:** 1.0.0  
**Effective:** 2026-12-16  
**Audience:** Internal WIMS staff only
