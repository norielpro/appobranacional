use appobranacional::MainWindow;

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let window = MainWindow::new()?;
    window.run()?;
    Ok(())
}
