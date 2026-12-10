import { Signal } from '@angular/core';

export interface MenuItem {
  label: string;
  icon?: string;
  items?: MenuItem[];
  action?: () => void;
  visible?: Signal<boolean | undefined>;
  rightText?: Signal<string>;
  dataCy?: string;
  destructive?: boolean;
  prependSeparator?: boolean;
  appendSeparator?: boolean;
}
