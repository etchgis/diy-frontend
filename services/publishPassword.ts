import { useGeneralStore } from '@/stores/general';

export type PasswordResult = { ok: true; isTempPassword: boolean } | { ok: false; message: string };

/** The header that carries the publishing password. It is URL-encoded because headers cannot hold every character. */
export function publishAuthorization(password: string): Record<string, string> {
  return password ? { Authorization: `Publish ${encodeURIComponent(password)}` } : {};
}

/**
 * Keeps what a published config says about its password. The server answers
 * hasPublishPassword and checks the password itself. A server that does not send it returns
 * the hash, and then the editor compares the password here.
 */
export function rememberPublishedPassword(config: any) {
  const { setPublishPassword, setIsTempPassword, setPasswordOnServer } = useGeneralStore.getState();
  const serverChecks = typeof config.hasPublishPassword === 'boolean';
  setPasswordOnServer(serverChecks && config.hasPublishPassword);
  setPublishPassword(serverChecks ? '' : config.publishPassword || '');
  setIsTempPassword(config.isTempPassword === true);
}

async function post(path: string, password: string, body?: object): Promise<PasswordResult> {
  try {
    const response = await fetch(`${process.env.NEXT_PUBLIC_BACKEND_URL}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...publishAuthorization(password) },
      body: JSON.stringify(body ?? {}),
    });
    const answer = await response.json().catch(() => ({}));
    if (response.ok) return { ok: true, isTempPassword: answer.isTempPassword === true };
    if (answer.code === 'wrong_password') return { ok: false, message: 'Incorrect password. Please try again.' };
    return { ok: false, message: answer.error || 'Could not check the password. Please try again.' };
  } catch {
    return { ok: false, message: 'Could not check the password. Please try again.' };
  }
}

export function checkPublishPassword(shortcode: string, password: string) {
  return post(`/check-password/${shortcode}`, password);
}

export function changePublishPassword(shortcode: string, password: string, newPassword: string) {
  return post(`/password/${shortcode}`, password, { newPassword });
}
