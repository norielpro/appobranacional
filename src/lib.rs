slint::include_modules!();

/// Android entry point used by android-activity / Slint.
#[cfg(target_os = "android")]
#[unsafe(no_mangle)]
fn android_main(app: slint::android::AndroidApp) {
    slint::android::init(app).expect("failed to initialize Slint Android backend");
    let window = MainWindow::new().expect("failed to create main window");
    window.run().expect("failed to run application");
}
