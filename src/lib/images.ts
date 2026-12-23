import { Dimensions, PixelRatio } from 'react-native';

/**
 * Picture sizes for the phone.
 *
 * The API sends Cloudinary links already set to the best format and quality,
 * but at one large size (up to 1600–2000px). A phone screen needs far less: a
 * full-width picture is ~1100px on most phones, a menu thumbnail ~220px. These
 * helpers ask Cloudinary for the size actually shown, which makes pictures load
 * several times faster on mobile data and uses less of the guest's data plan.
 * Links that aren't Cloudinary images (the bundled demo photos) pass through.
 */

// ".../image/upload/f_auto,q_auto,c_limit,w_1600/folder/id.jpg" (as the API builds it)
const OURS = /^(https:\/\/res\.cloudinary\.com\/[\w-]+\/image\/upload\/)f_auto,q_auto,c_limit,w_\d+\/(.+)$/;
// ".../image/upload/folder/id.jpg" (no transformation yet)
const PLAIN = /^(https:\/\/res\.cloudinary\.com\/[\w-]+\/image\/upload\/)(?![a-z]{1,4}_[^/,]+(?:,[a-z]{1,4}_[^/,]+)*\/)(.+)$/;

/** Round up to a few fixed sizes so pictures are cached and reused across screens. */
const STEPS = [160, 240, 320, 480, 640, 800, 960, 1200, 1600];
const step = (px: number) => STEPS.find((s) => s >= px) ?? STEPS[STEPS.length - 1];

/** The same Cloudinary image, at most `pixels` wide (or the link unchanged). */
export function sized(url: string | null | undefined, pixels: number): string {
  if (!url) return '';
  const m = OURS.exec(url) ?? PLAIN.exec(url);
  if (!m) return url;
  return `${m[1]}f_auto,q_auto,c_limit,w_${step(pixels)}/${m[2]}`;
}

/** For a picture `dpWidth` wide on screen (in layout units), sharp on this phone's screen. */
export const fit = (url: string | null | undefined, dpWidth: number) =>
  sized(url, PixelRatio.getPixelSizeForLayoutSize(dpWidth));

/** For a picture as wide as the screen. */
export const fullWidth = (url: string | null | undefined) => fit(url, Dimensions.get('window').width);
