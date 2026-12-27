import java.awt.Graphics2D;
import java.awt.RenderingHints;
import java.awt.image.BufferedImage;
import java.nio.file.Files;
import java.nio.file.Path;
import javax.imageio.ImageIO;

/** Android resource conversion only. All launcher artwork comes from icon-source.png. */
class LauncherIcons {
    static BufferedImage resize(BufferedImage image, int size) {
        // Halve progressively to retain fine strokes when scaling down to mdpi.
        while (image.getWidth() != size) {
            int side = Math.max(size, image.getWidth() / 2);
            BufferedImage target = new BufferedImage(side, side, BufferedImage.TYPE_INT_RGB);
            Graphics2D g = target.createGraphics();
            g.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BICUBIC);
            g.drawImage(image, 0, 0, side, side, null);
            g.dispose();
            image = target;
        }
        return image;
    }

    static void convert(BufferedImage source, Path dir, int dpi) throws Exception {
        Files.createDirectories(dir);
        ImageIO.write(resize(source, 48 * dpi / 160), "png", dir.resolve("ic_launcher.png").toFile());

        // A 70dp image keeps the last brush stroke inside the 66dp safe
        // circle. Extend edge pixels through the 72dp mask and motion overscan.
        int side = 108 * dpi / 160;
        int art = 70 * dpi / 160;
        int pad = (side - art) / 2;
        BufferedImage icon = resize(source, art);
        BufferedImage foreground = new BufferedImage(side, side, BufferedImage.TYPE_INT_RGB);
        BufferedImage monochrome = new BufferedImage(side, side, BufferedImage.TYPE_INT_ARGB);
        for (int y = 0; y < side; y++) {
            for (int x = 0; x < side; x++) {
                int color = icon.getRGB(Math.clamp(x - pad, 0, art - 1), Math.clamp(y - pad, 0, art - 1));
                foreground.setRGB(x, y, color);
                // Preserve the ink silhouettes and mist as different opacities.
                // The light moon lets the launcher's theme colour show through.
                int r = color >> 16 & 255, g = color >> 8 & 255, b = color & 255;
                int luma = (54 * r + 183 * g + 19 * b) >> 8;
                int alpha = Math.clamp((234 - luma) * 255 / 198, 0, 255);
                monochrome.setRGB(x, y, alpha << 24);
            }
        }
        ImageIO.write(foreground, "png", dir.resolve("ic_launcher_foreground.png").toFile());
        ImageIO.write(monochrome, "png", dir.resolve("ic_launcher_monochrome.png").toFile());
        System.out.println(dir.getFileName() + "  " + 48 * dpi / 160 + "px / " + side + "px");
    }

    public static void main(String[] args) throws Exception {
        BufferedImage source = ImageIO.read(Path.of(args[0]).toFile());
        if (source == null || source.getWidth() != source.getHeight() || source.getWidth() < 432) {
            throw new IllegalArgumentException("Expected a full-bleed square PNG of at least 432 × 432 pixels");
        }
        Path res = Path.of(args[1]);
        convert(source, res.resolve("mipmap-mdpi"), 160);
        convert(source, res.resolve("mipmap-hdpi"), 240);
        convert(source, res.resolve("mipmap-xhdpi"), 320);
        convert(source, res.resolve("mipmap-xxhdpi"), 480);
        convert(source, res.resolve("mipmap-xxxhdpi"), 640);
    }
}
