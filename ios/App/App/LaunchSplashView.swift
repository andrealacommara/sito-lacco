import UIKit
import CoreImage
import WebKit

// ====================== LAUNCH SPLASH ====================== //
// Splash animata sopra la WebView all'avvio: le onde del sito si disegnano da
// sinistra con una testina rossa, il logo entra sfocato e si mette a fuoco con
// un bagliore rosso e un riflesso di luce. Quando il sito è pronto
// (NativeSplash.hide dal codice web) il logo si allarga e svanisce sul sito.
// Segue il tema scelto nel sito (override di 24h) o quello di sistema.
final class LaunchSplashView: UIView {
    // Stesse onde dello sfondo del sito: (y relativa, ampiezza, frequenza, fase, velocità).
    private static let waves: [(y: CGFloat, amp: CGFloat, fr: CGFloat, ph: CGFloat, sp: CGFloat)] = [
        (0.10, 22, 0.007, 0.0, 0.014),
        (0.22, 18, 0.011, 1.2, 0.012),
        (0.35, 30, 0.006, 2.5, 0.016),
        (0.50, 26, 0.009, 0.8, 0.013),
        (0.63, 20, 0.013, 3.1, 0.018),
        (0.76, 28, 0.008, 1.8, 0.012),
        (0.88, 16, 0.012, 4.2, 0.015)
    ]

    static let themeKey = "lacco.splash.theme"
    static let themeExpiryKey = "lacco.splash.themeExpiresAt"

    /// Tempo minimo a schermo, perché l'animazione d'ingresso si veda tutta.
    private let minDuration: CFTimeInterval = 1.9
    /// Se il sito non risponde, la splash se ne va comunque.
    private let maxDuration: TimeInterval = 8

    private let red = UIColor(red: 243 / 255, green: 18 / 255, blue: 96 / 255, alpha: 1)
    private let logoContainer = UIView()
    private var waveLayers: [(layer: CAShapeLayer, y: CGFloat)] = []
    private var startTime: CFTimeInterval = 0
    private var built = false
    private var hiding = false

    var onFinish: (() -> Void)?

    override init(frame: CGRect) {
        super.init(frame: frame)
        backgroundColor = .systemBackground
        isUserInteractionEnabled = true
        autoresizingMask = [.flexibleWidth, .flexibleHeight]
    }

    required init?(coder: NSCoder) { fatalError("init(coder:) has not been implemented") }

    // Il tema si legge solo quando c'è la finestra: prima il traitCollection non è affidabile.
    override func didMoveToWindow() {
        super.didMoveToWindow()
        guard let window, !built, bounds.width > 0 else { return }
        built = true
        let dark = Self.prefersDark(system: window.traitCollection.userInterfaceStyle)
        overrideUserInterfaceStyle = dark ? .dark : .light
        backgroundColor = dark ? .black : .white
        build(dark: dark)
        startTime = CACurrentMediaTime()
        DispatchQueue.main.asyncAfter(deadline: .now() + maxDuration) { [weak self] in self?.hide() }
    }

    static func prefersDark(system: UIUserInterfaceStyle) -> Bool {
        let defaults = UserDefaults.standard
        if let theme = defaults.string(forKey: themeKey),
           defaults.double(forKey: themeExpiryKey) > Date().timeIntervalSince1970 * 1000 {
            return theme == "dark"
        }
        return system != .light
    }

    // ====================== BUILD ====================== //

    private func build(dark: Bool) {
        let reduceMotion = UIAccessibility.isReduceMotionEnabled
        let ink: UIColor = dark ? .white : .black
        // Su sfondo bianco l'alone rosso pieno è troppo: in chiaro è più tenue.
        let red = self.red
        let w = bounds.width, h = bounds.height

        // Le onde partono subito; le immagini sfocate del logo si preparano in
        // background, perché sul main thread ritardavano il primo frame.
        guard let base = UIImage(named: "SplashLogo") else { return }
        let logoW = min(w * 0.56, 320)
        let logoH = logoW * base.size.height / base.size.width
        // Margine attorno al logo: sfocatura e bagliore non vengono tagliati ai bordi.
        let pad = logoW * 0.25
        let box = CGSize(width: logoW + pad * 2, height: logoH + pad * 2)
        let scale = window?.screen.scale ?? 3
        let now = CACurrentMediaTime() + 0.05

        DispatchQueue.global(qos: .userInteractive).async { [weak self] in
            let logoSize = CGSize(width: logoW, height: logoH)
            let sharp = Self.render(base, color: ink, size: logoSize, pad: pad, scale: scale)
            let blurred = Self.blur(sharp, radius: 22 * scale * logoW / 300)
            let glow = Self.blur(
                Self.render(base, color: red.withAlphaComponent(dark ? 1 : 0.35), size: logoSize, pad: pad, scale: scale),
                radius: 14 * scale * logoW / 300
            )
            DispatchQueue.main.async {
                self?.addLogo(
                    sharp: sharp, blurred: blurred, glow: glow, box: box, logoW: logoW, pad: pad,
                    dark: dark, start: max(now + 0.45, CACurrentMediaTime())
                )
            }
        }

        // ---------- Onde ----------
        let k = min(w, 700) / 540 * 1.6
        for (i, wave) in Self.waves.enumerated() {
            let from = wavePath(wave, width: w, height: h, scale: k, time: 40)
            let to = wavePath(wave, width: w, height: h, scale: k, time: 160)

            let line = CAShapeLayer()
            line.frame = bounds
            line.path = from
            line.fillColor = nil
            line.strokeColor = ink.withAlphaComponent(dark ? 0.28 : 0.21).cgColor
            line.lineWidth = 1
            line.lineCap = .round
            layer.addSublayer(line)
            waveLayers.append((line, wave.y))

            if reduceMotion { continue }

            let delay = 0.08 * Double(i)
            let drawEnd = delay + 0.95
            let easeOut = CAMediaTimingFunction(controlPoints: 0.33, 1, 0.68, 1)

            let draw = CABasicAnimation(keyPath: "strokeEnd")
            draw.fromValue = 0
            draw.toValue = 1
            draw.beginTime = now + delay
            draw.duration = 0.95
            draw.timingFunction = easeOut
            draw.fillMode = .backwards
            line.add(draw, forKey: "draw")

            // Una volta disegnata, l'onda continua a muoversi piano come sul sito.
            let drift = CABasicAnimation(keyPath: "path")
            drift.fromValue = from
            drift.toValue = to
            drift.beginTime = now + drawEnd
            drift.duration = 3
            drift.timingFunction = CAMediaTimingFunction(name: .easeInEaseOut)
            drift.fillMode = .forwards
            drift.isRemovedOnCompletion = false
            line.add(drift, forKey: "drift")

            // Testina rossa che segue il tratto mentre si disegna.
            let head = CALayer()
            head.bounds = CGRect(x: 0, y: 0, width: 5, height: 5)
            head.cornerRadius = 2.5
            head.backgroundColor = red.cgColor
            head.shadowColor = red.cgColor
            head.shadowRadius = 4
            head.shadowOpacity = 0.9
            head.shadowOffset = .zero
            head.opacity = 0
            layer.addSublayer(head)

            let move = CAKeyframeAnimation(keyPath: "position")
            move.path = from
            move.calculationMode = .paced
            move.beginTime = now + delay
            move.duration = 0.95
            move.timingFunction = easeOut
            let show = CAKeyframeAnimation(keyPath: "opacity")
            show.values = [0.9, 0.9, 0]
            show.keyTimes = [0, 0.85, 1]
            show.beginTime = now + delay
            show.duration = 0.95
            head.add(move, forKey: "move")
            head.add(show, forKey: "show")
        }
    }

    // ---------- Logo ----------
    private func addLogo(
        sharp: UIImage, blurred: UIImage, glow: UIImage, box: CGSize, logoW: CGFloat, pad: CGFloat,
        dark: Bool, start logoStart: CFTimeInterval
    ) {
        let reduceMotion = UIAccessibility.isReduceMotionEnabled
        let w = bounds.width, h = bounds.height
        logoContainer.frame = CGRect(x: (w - box.width) / 2, y: (h - box.height) / 2, width: box.width, height: box.height)
        logoContainer.autoresizingMask = [.flexibleLeftMargin, .flexibleRightMargin, .flexibleTopMargin, .flexibleBottomMargin]
        addSubview(logoContainer)

        let glowView = UIImageView(image: glow)
        let blurView = UIImageView(image: blurred)
        let sharpView = UIImageView(image: sharp)
        for v in [glowView, blurView, sharpView] {
            v.frame = logoContainer.bounds
            v.contentMode = .scaleToFill
            logoContainer.addSubview(v)
        }

        if reduceMotion {
            blurView.alpha = 0
            glowView.alpha = 0.25
            return
        }

        let enter = CAMediaTimingFunction(controlPoints: 0.33, 1, 0.68, 1)

        let fadeIn = CABasicAnimation(keyPath: "opacity")
        fadeIn.fromValue = 0
        fadeIn.toValue = 1
        fadeIn.beginTime = logoStart
        fadeIn.duration = 0.8
        fadeIn.timingFunction = enter
        fadeIn.fillMode = .backwards
        logoContainer.layer.add(fadeIn, forKey: "in")

        let zoom = CABasicAnimation(keyPath: "transform.scale")
        zoom.fromValue = 1.12
        zoom.toValue = 1
        zoom.beginTime = logoStart
        zoom.duration = 0.8
        zoom.timingFunction = enter
        zoom.fillMode = .backwards
        logoContainer.layer.add(zoom, forKey: "zoom")

        // Messa a fuoco: la copia sfocata sparisce mentre quella nitida compare.
        blurView.alpha = 0
        let unblur = CABasicAnimation(keyPath: "opacity")
        unblur.fromValue = 1
        unblur.toValue = 0
        unblur.beginTime = logoStart
        unblur.duration = 0.8
        unblur.timingFunction = enter
        unblur.fillMode = .backwards
        blurView.layer.add(unblur, forKey: "unblur")

        let focus = CABasicAnimation(keyPath: "opacity")
        focus.fromValue = 0
        focus.toValue = 1
        focus.beginTime = logoStart + 0.1
        focus.duration = 0.7
        focus.timingFunction = enter
        focus.fillMode = .backwards
        sharpView.layer.add(focus, forKey: "focus")

        // Bagliore rosso: sale fino a ~1,35 s, poi resta un alone leggero.
        glowView.alpha = 0.25
        let pulse = CAKeyframeAnimation(keyPath: "opacity")
        pulse.values = [0, 0.55, 1, 0.45, 0.25]
        pulse.keyTimes = [0, 0.4, 0.62, 0.85, 1]
        pulse.beginTime = logoStart
        pulse.duration = 1.4
        pulse.fillMode = .backwards
        glowView.layer.add(pulse, forKey: "pulse")

        // Riflesso di luce che attraversa le lettere (mascherato dal logo).
        let sweepHost = CALayer()
        sweepHost.frame = logoContainer.bounds
        let mask = CALayer()
        mask.frame = sweepHost.bounds
        mask.contents = sharp.cgImage
        sweepHost.mask = mask
        let band = CAGradientLayer()
        let highlight = dark
            ? UIColor(red: 1, green: 0.92, blue: 0.94, alpha: 1)
            : UIColor(red: 1, green: 0.47, blue: 0.63, alpha: 1)
        band.colors = [highlight.withAlphaComponent(0).cgColor, highlight.cgColor, highlight.withAlphaComponent(0).cgColor]
        band.startPoint = CGPoint(x: 0, y: 0.5)
        band.endPoint = CGPoint(x: 1, y: 0.5)
        band.bounds = CGRect(x: 0, y: 0, width: logoW * 0.3, height: box.height * 1.6)
        band.position = CGPoint(x: -logoW * 0.3, y: box.height / 2)
        band.setAffineTransform(CGAffineTransform(rotationAngle: 0.25))
        sweepHost.addSublayer(band)
        logoContainer.layer.addSublayer(sweepHost)

        let sweep = CABasicAnimation(keyPath: "position.x")
        sweep.fromValue = pad - logoW * 0.3
        sweep.toValue = pad + logoW * 1.3
        sweep.beginTime = logoStart + 0.7
        sweep.duration = 0.6
        sweep.timingFunction = CAMediaTimingFunction(name: .easeInEaseOut)
        sweep.fillMode = .both
        sweep.isRemovedOnCompletion = false
        band.add(sweep, forKey: "sweep")
    }

    private func wavePath(
        _ wave: (y: CGFloat, amp: CGFloat, fr: CGFloat, ph: CGFloat, sp: CGFloat),
        width: CGFloat, height: CGFloat, scale: CGFloat, time: CGFloat
    ) -> CGPath {
        let path = UIBezierPath()
        var x: CGFloat = 0
        while x <= width {
            let xv = x / width * 660
            let p = sin(xv * wave.fr) * wave.amp * sin(time * wave.sp + wave.ph)
            let s2 = sin(xv * wave.fr * 1.7 + 0.5) * wave.amp * 0.3 * cos(time * wave.sp * 0.6 + wave.ph + 2.1)
            let point = CGPoint(x: x, y: wave.y * height + (p + s2) * scale)
            if x == 0 { path.move(to: point) } else { path.addLine(to: point) }
            x += 2
        }
        return path.cgPath
    }

    // ====================== IMAGES ====================== //

    /// Logo colorato su una tela trasparente con margine `pad` su ogni lato.
    private static func render(_ image: UIImage, color: UIColor, size: CGSize, pad: CGFloat, scale: CGFloat) -> UIImage {
        let format = UIGraphicsImageRendererFormat()
        format.scale = scale
        let canvas = CGSize(width: size.width + pad * 2, height: size.height + pad * 2)
        return UIGraphicsImageRenderer(size: canvas, format: format).image { _ in
            image.withTintColor(color, renderingMode: .alwaysOriginal)
                .draw(in: CGRect(origin: CGPoint(x: pad, y: pad), size: size))
        }
    }

    private static func blur(_ image: UIImage, radius: CGFloat) -> UIImage {
        guard let cg = image.cgImage else { return image }
        let input = CIImage(cgImage: cg)
        let output = input.clampedToExtent()
            .applyingFilter("CIGaussianBlur", parameters: [kCIInputRadiusKey: radius])
            .cropped(to: input.extent)
        guard let result = CIContext().createCGImage(output, from: input.extent) else { return image }
        return UIImage(cgImage: result, scale: image.scale, orientation: .up)
    }

    // ====================== HIDE ====================== //

    /// Chiamata quando il sito è pronto: aspetta la fine dell'ingresso, poi esce.
    func hide() {
        guard !hiding else { return }
        let elapsed = startTime > 0 ? CACurrentMediaTime() - startTime : minDuration
        let wait = UIAccessibility.isReduceMotionEnabled ? 0 : max(0, minDuration - elapsed)
        hiding = true
        DispatchQueue.main.asyncAfter(deadline: .now() + wait) { [weak self] in self?.runExit() }
    }

    private func runExit() {
        let duration = 0.55
        let reduceMotion = UIAccessibility.isReduceMotionEnabled

        // Il sito sotto entra con un leggero zoom all'indietro.
        let content = (superview as? WKWebView)?.scrollView
        if !reduceMotion, let content {
            content.transform = CGAffineTransform(scaleX: 1.06, y: 1.06)
            UIView.animate(withDuration: duration + 0.15, delay: 0, options: [.curveEaseOut]) {
                content.transform = .identity
            }
        }

        if !reduceMotion {
            // Le onde si aprono verso l'alto e verso il basso.
            CATransaction.begin()
            CATransaction.setAnimationDuration(duration)
            CATransaction.setAnimationTimingFunction(CAMediaTimingFunction(controlPoints: 0.55, 0, 1, 0.45))
            for (line, y) in waveLayers {
                line.transform = CATransform3DMakeTranslation(0, (y - 0.5) * bounds.height * 0.35, 0)
                line.opacity = 0
            }
            CATransaction.commit()

            UIView.animate(withDuration: duration, delay: 0, options: [.curveEaseIn]) {
                self.logoContainer.transform = CGAffineTransform(scaleX: 1.5, y: 1.5)
                self.logoContainer.alpha = 0
            }
        }

        UIView.animate(withDuration: duration, delay: 0, options: [.curveEaseInOut]) {
            self.alpha = 0
        } completion: { _ in
            self.removeFromSuperview()
            self.onFinish?()
        }
    }
}
