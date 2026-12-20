export interface StoredBiometricCredential {
  credentialId: string;
  spkiPublicKeyB64?: string;
  publicKeyAlg?: number;
  address: string;
  enrolledAt: number;
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(b64url: string): Uint8Array {
  const padded = b64url.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((b64url.length + 3) % 4);
  const bin = atob(padded);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

function randomChallengeBytes(len = 32): Uint8Array {
  const out = new Uint8Array(len);
  window.crypto.getRandomValues(out);
  return out;
}

function concatUint8(a: Uint8Array, b: Uint8Array): Uint8Array {
  const out = new Uint8Array(a.length + b.length);
  out.set(a, 0);
  out.set(b, a.length);
  return out;
}

/**
 * Converts an ASN.1 DER ECDSA P-256 signature into IEEE P1363 64-byte (r || s) format for WebCrypto.
 */
function derEcdsaToP1363(der: Uint8Array): Uint8Array | null {
  if (der.length < 8 || der[0] !== 0x30) return null;
  let offset = 2;
  if (der[1] & 0x80) {
    const lenBytes = der[1] & 0x7f;
    offset = 2 + lenBytes;
  }
  if (offset >= der.length || der[offset] !== 0x02) return null;
  const rLen = der[offset + 1];
  const rStart = offset + 2;
  const rEnd = rStart + rLen;
  if (rEnd >= der.length || der[rEnd] !== 0x02) return null;
  const sLen = der[rEnd + 1];
  const sStart = rEnd + 2;
  const sEnd = sStart + sLen;
  if (sEnd > der.length) return null;

  const rRaw = der.slice(rStart, rEnd);
  const sRaw = der.slice(sStart, sEnd);

  const normalize32 = (part: Uint8Array): Uint8Array => {
    let clean = part;
    while (clean.length > 32 && clean[0] === 0) {
      clean = clean.slice(1);
    }
    if (clean.length >= 32) return clean.slice(clean.length - 32);
    const out = new Uint8Array(32);
    out.set(clean, 32 - clean.length);
    return out;
  };

  return concatUint8(normalize32(rRaw), normalize32(sRaw));
}

export function isBiometricSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    Boolean(window.isSecureContext) &&
    typeof window.PublicKeyCredential !== 'undefined' &&
    Boolean(navigator.credentials)
  );
}

export async function enrollBiometricCredential(
  userLabel: string,
  address: string
): Promise<StoredBiometricCredential> {
  if (typeof window === 'undefined' || !window.isSecureContext) {
    throw new Error('Fingerprint requires HTTPS (userelic.xyz).');
  }
  if (typeof window.PublicKeyCredential === 'undefined' || !navigator.credentials) {
    throw new Error('Fingerprint sensor is not available on this device.');
  }

  const challenge = randomChallengeBytes(32);
  const userIdBytes = new TextEncoder().encode(address.slice(0, 48));
  const cleanLabel = (userLabel || 'Relic Wallet').trim();

  let cred: Credential | null = null;
  try {
    cred = await navigator.credentials.create({
      publicKey: {
        challenge: challenge.slice().buffer,
        rp: {
          name: 'Relic',
          id: window.location.hostname,
        },
        user: {
          id: userIdBytes.slice().buffer,
          name: cleanLabel,
          displayName: cleanLabel,
        },
        pubKeyCredParams: [
          { type: 'public-key', alg: -7 },
          { type: 'public-key', alg: -257 },
        ],
        authenticatorSelection: {
          authenticatorAttachment: 'platform',
          userVerification: 'required',
          residentKey: 'preferred',
        },
        timeout: 60_000,
        attestation: 'none',
      },
    });
  } catch (err) {
    const name = err instanceof DOMException ? err.name : '';
    if (name === 'NotAllowedError') {
      throw new Error('Fingerprint setup was cancelled.');
    }
    throw new Error('Fingerprint setup failed on this device.');
  }

  if (!cred || !(cred instanceof PublicKeyCredential)) {
    throw new Error('Fingerprint setup failed on this device.');
  }

  const resp = cred.response as AuthenticatorAttestationResponse;
  const credentialId = bytesToBase64Url(new Uint8Array(cred.rawId));
  let spkiPublicKeyB64: string | undefined;
  let publicKeyAlg: number | undefined;

  try {
    if (typeof resp.getPublicKey === 'function') {
      const spki = resp.getPublicKey();
      if (spki) {
        spkiPublicKeyB64 = bytesToBase64Url(new Uint8Array(spki));
      }
    }
    if (typeof resp.getPublicKeyAlgorithm === 'function') {
      publicKeyAlg = resp.getPublicKeyAlgorithm();
    }
  } catch {
    // Non-fatal: credentialId & UV flag verification remain enforced
  }

  return {
    credentialId,
    spkiPublicKeyB64,
    publicKeyAlg,
    address,
    enrolledAt: Date.now(),
  };
}

export async function verifyBiometricCredential(
  stored: StoredBiometricCredential
): Promise<boolean> {
  if (typeof window === 'undefined' || !window.isSecureContext) {
    throw new Error('Fingerprint requires HTTPS (userelic.xyz).');
  }
  if (!stored?.credentialId || !navigator.credentials) {
    throw new Error('Fingerprint not set up yet.');
  }

  const challenge = randomChallengeBytes(32);
  const expectedChallenge = bytesToBase64Url(challenge);

  let assertion: Credential | null = null;
  try {
    assertion = await navigator.credentials.get({
      publicKey: {
        challenge: challenge.slice().buffer,
        rpId: window.location.hostname,
        allowCredentials: [
          {
            type: 'public-key',
            id: base64UrlToBytes(stored.credentialId).slice().buffer,
            transports: ['internal', 'hybrid'],
          },
        ],
        userVerification: 'required',
        timeout: 60_000,
      },
    });
  } catch {
    throw new Error('Fingerprint did not match.');
  }

  if (!assertion || !(assertion instanceof PublicKeyCredential)) {
    throw new Error('Fingerprint did not match.');
  }

  const returnedId = bytesToBase64Url(new Uint8Array(assertion.rawId));
  if (returnedId !== stored.credentialId) {
    throw new Error('Fingerprint did not match.');
  }

  const resp = assertion.response as AuthenticatorAssertionResponse;
  const authData = new Uint8Array(resp.authenticatorData);
  const clientDataBytes = new Uint8Array(resp.clientDataJSON);

  // Verify AuthenticatorData UP (0x01) + UV (0x04) flags — requires actual biometric verification
  if (authData.length < 37) {
    throw new Error('Fingerprint did not match.');
  }
  const flags = authData[32];
  const userPresent = (flags & 0x01) !== 0;
  const userVerified = (flags & 0x04) !== 0;
  if (!userPresent || !userVerified) {
    throw new Error('Fingerprint did not match.');
  }

  // Verify challenge & assertion type
  try {
    const clientJson = JSON.parse(new TextDecoder().decode(clientDataBytes)) as {
      type?: string;
      challenge?: string;
    };
    if (clientJson.type !== 'webauthn.get' || clientJson.challenge !== expectedChallenge) {
      throw new Error('Fingerprint did not match.');
    }
  } catch {
    throw new Error('Fingerprint did not match.');
  }

  // Verify ECDSA P-256 signature when SPKI public key is stored
  if (stored.spkiPublicKeyB64 && (stored.publicKeyAlg === undefined || stored.publicKeyAlg === -7) && window.crypto?.subtle) {
    try {
      const spkiBytes = base64UrlToBytes(stored.spkiPublicKeyB64);
      const cryptoKey = await window.crypto.subtle.importKey(
        'spki',
        spkiBytes.slice().buffer,
        { name: 'ECDSA', namedCurve: 'P-256' },
        false,
        ['verify']
      );
      const clientHash = new Uint8Array(
        await window.crypto.subtle.digest('SHA-256', clientDataBytes.slice().buffer)
      );
      const signedData = concatUint8(authData, clientHash);
      const derSig = new Uint8Array(resp.signature);
      const p1363Sig = derEcdsaToP1363(derSig) || derSig;

      const sigValid = await window.crypto.subtle.verify(
        { name: 'ECDSA', hash: 'SHA-256' },
        cryptoKey,
        p1363Sig.slice().buffer,
        signedData.slice().buffer
      );
      if (!sigValid) {
        throw new Error('Fingerprint did not match.');
      }
    } catch {
      throw new Error('Fingerprint did not match.');
    }
  }

  return true;
}
