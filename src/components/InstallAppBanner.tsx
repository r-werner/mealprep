import React, { useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, RADIUS, SPACING } from '../theme/theme';

const DISMISS_KEY = '@maasprep/v1/install_banner_dismissed';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

/**
 * Web-only smart PWA install banner:
 * - Android Chrome/Edge: triggers native 1-tap OS install prompt
 * - iOS Safari: shows crisp 2-step "Share -> Add to Home Screen" tip
 * - Automatically hides once launched as an installed standalone app or dismissed
 */
export function InstallAppBanner() {
  const [visible, setVisible] = useState(false);
  const [isIos, setIsIos] = useState(false);
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;

    const nav = window.navigator as Navigator & { standalone?: boolean };
    const isStandalone =
      Boolean(nav.standalone) ||
      window.matchMedia?.('(display-mode: standalone)').matches;

    if (isStandalone) return;

    const ua = nav.userAgent || '';
    const iosDevice = /iPad|iPhone|iPod/.test(ua);
    setIsIos(iosDevice);

    let alive = true;
    AsyncStorage.getItem(DISMISS_KEY).then((val) => {
      if (!alive || val === '1') return;
      setVisible(true);
    });

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
      setVisible(true);
    };

    const onAppInstalled = () => {
      setVisible(false);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onAppInstalled);

    return () => {
      alive = false;
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onAppInstalled);
    };
  }, []);

  if (Platform.OS !== 'web' || !visible) return null;

  const dismiss = () => {
    setVisible(false);
    void AsyncStorage.setItem(DISMISS_KEY, '1');
  };

  const handleInstall = async () => {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    const choice = await deferredPrompt.userChoice;
    if (choice.outcome === 'accepted') {
      setVisible(false);
    }
    setDeferredPrompt(null);
  };

  return (
    <View style={styles.banner}>
      <View style={styles.iconBox}>
        <Ionicons name="phone-portrait-outline" size={18} color={COLORS.primary} />
      </View>

      <View style={{ flex: 1, gap: 2 }}>
        <Text style={styles.title}>Add MaasPrep to your Home Screen</Text>
        <Text style={styles.sub}>
          {deferredPrompt
            ? 'Install for full-screen & offline supermarket mode.'
            : isIos
              ? 'Tap Share (↑) → "Add to Home Screen" for offline supermarket mode.'
              : 'Use your browser menu → "Add to Home Screen" for offline use.'}
        </Text>
      </View>

      {deferredPrompt ? (
        <Pressable onPress={handleInstall} style={styles.installBtn}>
          <Text style={styles.installBtnText}>Install</Text>
        </Pressable>
      ) : null}

      <Pressable onPress={dismiss} hitSlop={8} style={styles.closeBtn}>
        <Ionicons name="close" size={16} color={COLORS.textMuted} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    marginHorizontal: SPACING.lg,
    marginBottom: SPACING.sm,
    paddingHorizontal: SPACING.md,
    paddingVertical: 10,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.primarySoft,
    borderWidth: 1,
    borderColor: '#C5E1D1',
  },
  iconBox: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.primaryDark,
  },
  sub: {
    fontSize: 11,
    lineHeight: 15,
    color: COLORS.textSecondary,
  },
  installBtn: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: RADIUS.pill,
  },
  installBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.white,
  },
  closeBtn: {
    padding: 2,
  },
});
