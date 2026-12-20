slint::include_modules!();

use chrono::Datelike;
use serde_json::Value;
use std::thread;

const CONFIG_URL: &str = "https://raw.githubusercontent.com/norielpro/appobranacional/main/data/biblia_abierta_cuba_datos_demo.json";

fn value_text(value: Option<&Value>) -> String {
    value
        .and_then(Value::as_str)
        .filter(|s| !s.trim().is_empty() && !s.eq_ignore_ascii_case("no") && !s.eq_ignore_ascii_case("null"))
        .unwrap_or("No tiene esos datos")
        .to_string()
}

fn apply_config(window: &MainWindow, config: Value) {
    let today = chrono::Local::now().format("%Y-%m-%d").to_string();

    if let Some(promises) = config.pointer("/inicio/promesas_diarias").and_then(Value::as_array) {
        let active: Vec<&Value> = promises.iter()
            .filter(|item| item.get("activo").and_then(Value::as_bool).unwrap_or(true))
            .collect();
        if !active.is_empty() {
            let day = chrono::Local::now().ordinal0() as usize;
            let promise = active[day % active.len()];
            window.set_promise_text(value_text(promise.get("texto")).into());
            window.set_promise_reference(value_text(promise.get("referencia")).into());
        }
    }

    let activity_text = config.pointer("/actividades/eventos")
        .and_then(Value::as_array)
        .map(|events| {
            let visible: Vec<String> = events.iter()
                .filter(|event| event.get("visible").and_then(Value::as_bool).unwrap_or(true))
                .filter_map(|event| event.get("titulo").and_then(Value::as_str))
                .take(3)
                .map(str::to_string)
                .collect();
            if visible.is_empty() { "No hay actividades publicadas".to_string() }
            else { visible.join("\n") }
        })
        .unwrap_or_else(|| "No hay actividades disponibles".to_string());
    window.set_activity_summary(activity_text.into());

    let program = config.pointer("/programas_eventos/programas")
        .and_then(Value::as_array)
        .and_then(|programs| programs.iter().find(|item| item.get("fecha").and_then(Value::as_str) == Some(today.as_str())));
    let program_text = if let Some(program) = program {
        let name = value_text(program.get("nombre_evento"));
        let sessions = program.get("sesiones").and_then(Value::as_array)
            .map(|items| items.iter().take(4).filter_map(|item| {
                let time = item.get("hora_inicio").and_then(Value::as_str).unwrap_or("--:--");
                let title = item.get("titulo").and_then(Value::as_str).unwrap_or("Actividad");
                Some(format!("{time}  {title}"))
            }).collect::<Vec<_>>().join("\n"))
            .unwrap_or_default();
        format!("{name}\n{sessions}")
    } else {
        "No hay un programa publicado para hoy.".to_string()
    };
    window.set_program_summary(program_text.into());
    window.set_sync_status("Datos actualizados desde Internet".into());
}

pub fn load_remote_config(window: &MainWindow) {
    let weak = window.as_weak();
    thread::spawn(move || {
        let result = reqwest::blocking::get(CONFIG_URL)
            .and_then(|response| response.error_for_status())
            .and_then(|response| response.json::<Value>());

        match result {
            Ok(config) => {
                let _ = weak.upgrade_in_event_loop(move |ui| apply_config(&ui, config));
            }
            Err(error) => {
                let message = format!("No se pudo actualizar: {error}");
                let _ = weak.upgrade_in_event_loop(move |ui| {
                    ui.set_sync_status(message.into());
                });
            }
        }
    });
}

/// Android entry point used by android-activity / Slint.
#[cfg(target_os = "android")]
#[unsafe(no_mangle)]
fn android_main(app: slint::android::AndroidApp) {
    slint::android::init(app).expect("failed to initialize Slint Android backend");
    let window = MainWindow::new().expect("failed to create main window");
    load_remote_config(&window);
    window.run().expect("failed to run application");
}
