// Title screen art (A7): background scene, logo and crossed-swords mark in assets/generated/title/ (built by
// tools/make-title-art.cjs). Imported through Vite so the URLs follow --base=/games/<id>/.
import bg from '../../assets/generated/title/title-bg.png';
import logo from '../../assets/generated/title/logo.png';
import logoSmall from '../../assets/generated/title/logo-small.png';
import mark from '../../assets/generated/title/mark-32.png';
import mark16 from '../../assets/generated/title/mark-16.png';

export const TITLE_BG = bg;
export const TITLE_LOGO = logo;
export const TITLE_LOGO_SMALL = logoSmall;
export const BRAND_MARK = mark;
export const BRAND_MARK_16 = mark16;
