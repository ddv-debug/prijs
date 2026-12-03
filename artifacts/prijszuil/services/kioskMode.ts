import { Platform } from "react-native";

export async function enableImmersiveMode(): Promise<void> {
  if (Platform.OS !== "android") return;
  try {
    const NavigationBar = await import("expo-navigation-bar");
    await NavigationBar.setVisibilityAsync("hidden");
    await NavigationBar.setBehaviorAsync("inset-swipe");
  } catch {
    // ignore — not critical
  }
}

export async function disableImmersiveMode(): Promise<void> {
  if (Platform.OS !== "android") return;
  try {
    const NavigationBar = await import("expo-navigation-bar");
    await NavigationBar.setVisibilityAsync("visible");
    await NavigationBar.setBehaviorAsync("default");
  } catch {
    // ignore
  }
}
