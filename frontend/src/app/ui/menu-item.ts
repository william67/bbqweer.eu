// One entry of a mat-menu that is built in code
export interface MenuItem {
    label?: string;
    icon?: string;
    disabled?: boolean;
    separator?: boolean;
    command?: () => void;
}
