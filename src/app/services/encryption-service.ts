import { Injectable } from '@angular/core';
import * as CryptoJS from 'crypto-js';

@Injectable({
  providedIn: 'root',
})
export class EncryptionService {

  private encoder = new TextEncoder();
  private decoder = new TextDecoder();

  private SECRET_KEY = '0123456789ABCDEF0123456789ABCDEF';
  private cachedKey?: CryptoKey;

  // ✅ check: Web Crypto available or not
  private get isWebCryptoAvailable(): boolean {
    return !!(window.crypto && window.crypto.subtle);
  }

  // 🔐 Web Crypto subtle (safe access)
  private get subtle(): SubtleCrypto {
    return window.crypto.subtle;
  }

  // 🔑 Import AES-GCM key (Web Crypto)
  private async getKey(): Promise<CryptoKey> {
    if (this.cachedKey) return this.cachedKey;

    const keyData = this.encoder.encode(this.SECRET_KEY.padEnd(32, ' '));

    this.cachedKey = await this.subtle.importKey(
      'raw',
      keyData,
      { name: 'AES-GCM' },
      false,
      ['encrypt', 'decrypt']
    );

    return this.cachedKey;
  }

  // 🔐 Encrypt
  async encrypt(message: string): Promise<string> {

    // ✅ HTTPS → Web Crypto
    if (this.isWebCryptoAvailable) {
      const iv = window.crypto.getRandomValues(new Uint8Array(12));
      const key = await this.getKey();

      const encrypted = await this.subtle.encrypt(
        { name: 'AES-GCM', iv },
        key,
        this.encoder.encode(message)
      );

      return btoa(
        String.fromCharCode(...iv, ...new Uint8Array(encrypted))
      );
    }

    // ⚠️ HTTP fallback → CryptoJS
    return CryptoJS.AES.encrypt(message, this.SECRET_KEY).toString();
  }

  // 🔓 Decrypt
  async decrypt(payload: string): Promise<string> {

    // ✅ HTTPS → Web Crypto
    if (this.isWebCryptoAvailable) {
      const combined = Uint8Array.from(atob(payload), c => c.charCodeAt(0));
      const iv = combined.slice(0, 12);
      const data = combined.slice(12);

      const key = await this.getKey();
      const decrypted = await this.subtle.decrypt(
        { name: 'AES-GCM', iv },
        key,
        data
      );

      return this.decoder.decode(decrypted);
    }

    // ⚠️ HTTP fallback → CryptoJS
    const bytes = CryptoJS.AES.decrypt(payload, this.SECRET_KEY);
    return bytes.toString(CryptoJS.enc.Utf8);
  }
}
