export default ({ config }) => {
  // Generate a unique version code using current timestamp (seconds since epoch)
  const versionCode = Math.floor(Date.now() / 1000);

  return {
    ...config,
    "expo": {
      "name": "SanFPL",
      "slug": "SanFPL",
      "version": "1.0.0",
      "orientation": "portrait",
      "icon": "./assets/images/icon.png",
      "scheme": "sanfpl",
      "userInterfaceStyle": "automatic",
      "newArchEnabled": true,
      "ios": {
        ...config?.expo?.ios,
        buildNumber: `${versionCode}`, // Always increasing
        "supportsTablet": true
      },
      "android": {
        ...config.expo?.android,
        versionCode, // Always unique
        "adaptiveIcon": {
          "backgroundColor": "#E6F4FE",
          "foregroundImage": "./assets/images/android-icon-foreground.png",
          "backgroundImage": "./assets/images/android-icon-background.png",
          "monochromeImage": "./assets/images/android-icon-monochrome.png"
        },
        "edgeToEdgeEnabled": true,
        "predictiveBackGestureEnabled": false,
        "package": "com.seddig.SanFPL"
      },
      "web": {
        "output": "static",
        "favicon": "./assets/images/favicon.png"
      },
      "plugins": [
        "expo-router",
        [
          "expo-splash-screen",
          {
            "image": "./assets/images/splash-icon.png",
            "imageWidth": 200,
            "resizeMode": "contain",
            "backgroundColor": "#ffffff",
            "dark": {
              "backgroundColor": "#000000"
            }
          }
        ]
      ],
      "experiments": {
        "typedRoutes": true,
        "reactCompiler": true
      },
      "extra": {
        "router": {},
        "eas": {
          "projectId": "d337532d-d84b-472c-a747-c9b7a2941d2c"
        }
      },
      "runtimeVersion": {
        "policy": "appVersion"
      },
      "updates": {
        "url": "https://u.expo.dev/d337532d-d84b-472c-a747-c9b7a2941d2c"
      }
    }
  }
}