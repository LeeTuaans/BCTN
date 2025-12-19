import 'dotenv/config';

export default {
  expo: {
    name: "BCTN",
    slug: "BCTN",
    version: "1.7.0",
    orientation: "portrait",
    icon: "./assets/images/icon.png",
    scheme: "bctn",
    userInterfaceStyle: "automatic",
    newArchEnabled: true,
    updates: {
      url: "https://u.expo.dev/559d5c28-4b96-458b-9c5b-d9596c9a7e45"
    },
    // runtimeVersion: {
    //   policy: "appVersion"
    // },
     runtimeVersion: "1.7.0",
    ios: {
      supportsTablet: true,
      "infoPlist": {
        "NSAppTransportSecurity": {
          "NSAllowsArbitraryLoads": true
        }
      }
    },
    android: {
      package: "com.leetuan.bctn",
      versionCode: 5,
      adaptiveIcon: {
        foregroundImage: "./assets/images/adaptive-icon.png",
        backgroundColor: "#ffffff"
      },
      edgeToEdgeEnabled: true,
      googleServicesFile: "./google-services.json",
      // Tăng memory heap cho Android
      jsEngine: "hermes",
      //Network permissions + Realtime
      permissions: [
        "INTERNET",
        "ACCESS_NETWORK_STATE",
        "WAKE_LOCK"
      ]
    },
    web: {
      bundler: "metro",
      output: "static",
      favicon: "./assets/images/favicon.png"
    },
    plugins: [
      "expo-router",
      "expo-video",
      "expo-web-browser",
      "./plugins/withNetworkSecurityConfig",
      [
        "expo-notifications",
        {
          "icon": "./assets/images/social.png",
          "color": "#00C26F",
          "sounds": []
        }
      ],
      [
        "expo-splash-screen",
        {
          image: "./assets/images/splash-icon.png",
          imageWidth: 200,
          resizeMode: "contain",
          backgroundColor: "#ffffff"
        }
      ],
      [
        "expo-build-properties",
        {
          "android": {
            "largeHeap": true,
            "enableProguardInReleaseBuilds": true,
            "enableShrinkResourcesInReleaseBuilds": true,
            "usesCleartextTraffic": true,
            "networkSecurityConfig": {
              "cleartextTrafficPermitted": true
            }
          }
        }
      ]
    ],
    experiments: {
      typedRoutes: true
    },
    extra: {
      //  Load từ .env file
      supabaseUrl: process.env.EXPO_PUBLIC_SUPABASE_URL,
      supabaseAnonKey: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY,
      openaiApiKey: process.env.OPENAI_API_KEY,
      eas: {
        projectId: "559d5c28-4b96-458b-9c5b-d9596c9a7e45"
      }
    }
  }
};
