const TAB_ROUTES = new Set(['Home', 'Fixtures', 'Leagues', 'Stats', 'Settings']);

let rootNavigation: any = null;

export function registerRootNavigation(nav: any) {
  if (nav) {
    rootNavigation = nav;
  }
}

export function navigateGlobal(
  routeName: string | undefined,
  params?: Record<string, any>
) {
  if (!routeName || !rootNavigation) return;
  try {
    if (TAB_ROUTES.has(routeName)) {
      rootNavigation.navigate('MainTabs', {
        screen: routeName,
        params,
      });
    } else {
      rootNavigation.navigate(routeName, params);
    }
  } catch (err) {
    console.warn('Global navigation failed:', err);
  }
}
