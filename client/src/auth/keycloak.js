import Keycloak from 'keycloak-js';

const configured =
  import.meta.env.VITE_KEYCLOAK_URL &&
  !import.meta.env.VITE_KEYCLOAK_URL.includes('CHANGE_ME') &&
  import.meta.env.VITE_KEYCLOAK_REALM &&
  !import.meta.env.VITE_KEYCLOAK_REALM.includes('CHANGE_ME');

export const keycloakConfigured = Boolean(configured);

export const keycloak = configured
  ? new Keycloak({
      url: import.meta.env.VITE_KEYCLOAK_URL,
      realm: import.meta.env.VITE_KEYCLOAK_REALM,
      clientId: import.meta.env.VITE_KEYCLOAK_CLIENT_ID,
    })
  : null;

export async function initKeycloak() {
  if (!keycloak) return false;
  const authenticated = await keycloak.init({
    onLoad: 'check-sso',
    pkceMethod: 'S256',
    silentCheckSsoRedirectUri: `${window.location.origin}/silent-check-sso.html`,
  });
  if (authenticated) {
    // keep the token fresh for API calls and the websocket connection
    setInterval(() => keycloak.updateToken(30).catch(() => keycloak.login()), 20_000);
  }
  return authenticated;
}
