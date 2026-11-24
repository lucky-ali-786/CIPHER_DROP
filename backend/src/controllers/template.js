// src/controllers/template.js
export const htmlTemplate = (name, otp) => {
    const currentYear = new Date().getFullYear();

    return `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #09090b; padding: 40px 20px; color: #e4e4e7; line-height: 1.6;">
        <div style="max-width: 480px; margin: 0 auto; background-color: #18181b; border-radius: 12px; border: 1px solid #27272a; overflow: hidden; box-shadow: 0 20px 25px -5px rgba(0, 0, 0, 0.5);">
            
            <!-- Header: Updated with Brand Colors and Inline SVG Logo -->
            <div style="padding: 32px 32px 24px; border-bottom: 1px solid #27272a;">
                <h1 style="margin: 0; font-size: 22px; font-weight: 600; color: #ffffff; letter-spacing: -0.5px; display: flex; align-items: center;">
                    <!-- Inline SVG Shield/Lock Logo (Instantly loads in emails without triggering "Download Images" blocks) -->
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#f59e0b" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="margin-right: 12px; vertical-align: middle;">
                        <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path>
                        <path d="M9 11v-2a3 3 0 0 1 6 0v2"></path>
                        <rect x="8" y="11" width="8" height="5" rx="1" fill="#f59e0b"></rect>
                    </svg>
                    CipherDrop
                </h1>
            </div>

            <!-- Body -->
            <div style="padding: 32px;">
                <p style="margin: 0 0 16px; font-size: 15px; color: #a1a1aa;">Hello ${name},</p>
                <p style="margin: 0 0 28px; font-size: 15px; color: #a1a1aa;">A request was made to authorize an action in your zero-knowledge vault. Please use the following verification code to proceed. This code expires in <strong style="color: #e4e4e7; font-weight: 600;">3 minutes</strong>.</p>
                
                <!-- OTP Box: white-space: nowrap forces it onto a single line, optimized letter-spacing prevents overflow -->
                <div style="background-color: #09090b; border: 1px solid #27272a; border-radius: 8px; padding: 24px 10px; text-align: center; margin-bottom: 28px; overflow: hidden;">
                    <span style="font-family: 'SFMono-Regular', Consolas, 'Liberation Mono', Menlo, monospace; font-size: 32px; font-weight: 700; letter-spacing: 6px; color: #f59e0b; white-space: nowrap; display: inline-block; padding-left: 6px;">${otp}</span>
                </div>
                
                <p style="margin: 0; font-size: 14px; color: #71717a;">If you did not initiate this request, you can safely ignore this email. Your vault remains secure.</p>
            </div>

            <!-- Security Footer -->
            <div style="padding: 24px 32px; background-color: #0f0f11; border-top: 1px solid #27272a;">
                <p style="margin: 0 0 12px; font-size: 12px; color: #71717a; line-height: 1.5;">
                    <strong style="color: #a1a1aa;">Security Notice:</strong> CipherDrop operates on a strict zero-knowledge architecture. Our servers and staff will never have access to your Master Vault Key (MVK) or unencrypted files.
                </p>
                <p style="margin: 0; font-size: 12px; color: #52525b;">&copy; ${currentYear} CipherDrop. All rights reserved.</p>
            </div>

        </div>
    </div>
    `;
};