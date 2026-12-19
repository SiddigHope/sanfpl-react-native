import { type NavigationProp, useNavigation } from '@react-navigation/native';
import { useNavigation as useExpoRouterNavigation } from 'expo-router';
import { Platform } from 'react-native';

const useNav = () => {
  const navigation = useNavigation<NavigationProp<Record<string, object | undefined>>>();
  const expoRouterNavigation = useExpoRouterNavigation<NavigationProp<Record<string, object | undefined>>>();

  const navigate = (name: string, params: Record<string, unknown> = {}) => {
    try {
      if (Platform.OS === 'web') {
        expoRouterNavigation.navigate(name, params);
      } else {
        navigation.navigate(name, params);
      }
    } catch (error) {
      console.log(`Can't navigate to:: , ${name} \n ${error}`);
    }
  };

  return { navigate };
};

export default useNav;
