slint::include_modules!();

use chrono::Datelike;
use serde_json::Value;
use std::{sync::{Arc, Mutex}, thread, time::Duration};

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


fn contact_value(contact: &Value, field: &str) -> String {
    let value = contact.get(field);
    match value {
        Some(Value::String(s)) if !s.trim().is_empty() && !s.eq_ignore_ascii_case("no") && !s.eq_ignore_ascii_case("null") => s.trim().to_string(),
        Some(Value::Number(n)) => n.to_string(),
        Some(Value::Array(items)) if !items.is_empty() => items.iter().filter_map(Value::as_str).collect::<Vec<_>>().join(", "),
        _ => "No tiene esos datos".to_string(),
    }
}

fn find_contact_list(value: &Value) -> Option<&Vec<Value>> {
    if let Some(items) = value.as_array() { return Some(items); }
    for key in ["contactos", "contacts", "data", "personas", "directorio", "results"] {
        if let Some(items) = value.get(key).and_then(Value::as_array) { return Some(items); }
        if let Some(nested) = value.get(key) {
            if let Some(items) = find_contact_list(nested) { return Some(items); }
        }
    }
    None
}

fn format_contacts(value: &Value) -> Option<String> {
    let entries = find_contact_list(value)?;
    let mut blocks = Vec::new();
    for person in entries {
        if !person.is_object() { continue; }
        let name = format!("{} {}", contact_value(person, "nombre"), contact_value(person, "apellidos"));
        let fields = [
            ("Credencial", "credencial"), ("Distrito", "distrito"),
            ("Dirección", "direccion"), ("Ciudad", "ciudad"),
            ("Provincia", "provincia"), ("Móvil", "movil"),
            ("Correo", "correo"), ("Iglesia", "iglesia"),
            ("Presbiterios", "presbiterios"),
        ];
        let mut lines = vec![name];
        for (label, key) in fields {
            lines.push(format!("{label}: {}", contact_value(person, key)));
        }
        blocks.push(lines.join("\\n"));
    }
    if blocks.is_empty() { None } else { Some(blocks.join("\n\n────────────\n\n")) }
}

fn load_contacts(url: String, weak: slint::Weak<MainWindow>) {
    thread::spawn(move || {
        let result = reqwest::blocking::Client::builder()
            .connect_timeout(Duration::from_secs(8))
            .timeout(Duration::from_secs(20))
            .build()
            .and_then(|client| client.get(&url).send())
            .and_then(|response| response.error_for_status())
            .and_then(|response| response.json::<Value>());
        match result {
            Ok(data) => {
                let formatted = format_contacts(&data);
                let _ = weak.upgrade_in_event_loop(move |ui| {
                    match formatted {
                        Some(text) => {
                            ui.set_contacts_text(text.into());
                            ui.set_contacts_message("Directorio actualizado.".into());
                        }
                        None => {
                            ui.set_contacts_text("La API respondió, pero no contiene una lista de contactos válida. No se mostrarán datos de demostración.".into());
                            ui.set_contacts_message("No se encontró un directorio válido.".into());
                        }
                    }
                });
            }
            Err(error) => {
                let message = format!("No se pudieron descargar los contactos: {error}");
                let _ = weak.upgrade_in_event_loop(move |ui| {
                    ui.set_contacts_text("No hay contactos disponibles sin conexión. No se mostrarán datos de demostración.".into());
                    ui.set_contacts_message(message.into());
                });
            }
        }
    });
}

// This function runs only after the Slint event loop has started.
// Network work stays on a background thread and has a timeout, so the
// first screen never depends on Internet access.
fn start_remote_config_load(weak: slint::Weak<MainWindow>, contacts_key: Arc<Mutex<Option<String>>>, contacts_url: Arc<Mutex<Option<String>>>) {
    thread::spawn(move || {
        let result = reqwest::blocking::Client::builder()
            .connect_timeout(Duration::from_secs(8))
            .timeout(Duration::from_secs(15))
            .build()
            .and_then(|client| client.get(CONFIG_URL).send())
            .and_then(|response| response.error_for_status())
            .and_then(|response| response.json::<Value>());

        match result {
            Ok(config) => {
                let key = config.pointer("/acceso/clave_contactos").and_then(Value::as_str).map(str::to_string);
                let url = config.pointer("/contactos/url_api").and_then(Value::as_str).map(str::to_string);
                if let Ok(mut stored) = contacts_key.lock() { *stored = key; }
                if let Ok(mut stored) = contacts_url.lock() { *stored = url; }
                let _ = weak.upgrade_in_event_loop(move |ui| apply_config(&ui, config));
            }
            Err(error) => {
                let message = format!("Sin conexión: se muestran los datos disponibles. ({error})");
                let _ = weak.upgrade_in_event_loop(move |ui| {
                    ui.set_sync_status(message.into());
                });
            }
        }
    });
}

#[cfg(target_os = "android")]
#[unsafe(no_mangle)]
fn android_main(app: slint::android::AndroidApp) {
    if let Err(error) = slint::android::init(app) {
        eprintln!("No se pudo iniciar Slint en Android: {error}");
        return;
    }

    let window = match MainWindow::new() {
        Ok(window) => window,
        Err(error) => {
            eprintln!("No se pudo crear la ventana principal: {error}");
            return;
        }
    };

    // The access key is read from the central JSON, not hardcoded in the APK.
    let contacts_key: Arc<Mutex<Option<String>>> = Arc::new(Mutex::new(None));\n    let contacts_url: Arc<Mutex<Option<String>>> = Arc::new(Mutex::new(None));
    let key_for_callback = contacts_key.clone();
    let weak_for_callback = window.as_weak();
    let url_for_callback = contacts_url.clone();
    window.on_verify_contacts(move |entered| {
        let expected = key_for_callback.lock().ok().and_then(|stored| stored.clone());
        if let Some(ui) = weak_for_callback.upgrade() {
            match expected {
                None => ui.set_contacts_message("Todavía se están cargando los datos. Inténtalo de nuevo.".into()),
                Some(expected_key) if !expected_key.is_empty() && entered.as_str() == expected_key.as_str() => {
                    ui.set_contacts_unlocked(true);
                    ui.set_contacts_message("Clave correcta. Descargando directorio...".into());
                    ui.set_contacts_password("".into());
                    ui.set_contacts_text("Cargando contactos...".into());
                    let url = url_for_callback.lock().ok().and_then(|stored| stored.clone());
                    if let Some(url) = url { load_contacts(url, weak_for_callback.clone()); }
                    else { ui.set_contacts_text("La configuración no contiene la dirección de la API de contactos.".into()); }
                }
                _ => {
                    ui.set_contacts_message("Contraseña incorrecta. Comprueba e inténtalo otra vez.".into());
                    ui.set_contacts_password("".into());
                }
            }
        }
    });

    // Show the local screen first. The timer starts the JSON request only
    // after Android has entered Slint's event loop.
    let weak = window.as_weak();
    let key_for_loader = contacts_key.clone();
    let url_for_loader = contacts_url.clone();
    let _ = slint::Timer::single_shot(Duration::from_millis(700), move || {
        start_remote_config_load(weak, key_for_loader, url_for_loader);
    });

    if let Err(error) = window.run() {
        eprintln!("Error en la ventana principal: {error}");
    }
}
