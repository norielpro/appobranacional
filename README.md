# App Obra Nacional

Aplicación Android desarrollada principalmente con **Rust + Slint**, con persistencia local mediante **SQLite**.

## Estado

Este repositorio contiene la base técnica inicial. La definición funcional de la aplicación (módulos, pantallas y entidades de datos) queda pendiente de concretar para evitar inventar requisitos.

## Tecnología

- Rust
- Slint 1.19
- SQLite mediante rusqlite
- Android ARM64 (aarch64)
- GitHub Actions para compilar la APK

## Compilación local de escritorio

```bash
cargo run
```

## Compilación Android

Requisitos: Android SDK, Android NDK r30 o superior, Java 17 y el target Rust Android.

```bash
rustup target add aarch64-linux-android
cargo install --locked cargo-apk2
cargo apk2 build --target aarch64-linux-android --lib --release
```

La APK se genera en `target/release/apk/`.

## GitHub Actions

El workflow `.github/workflows/android.yml` se ejecuta al hacer push o pull request a `main`, y también manualmente desde la pestaña **Actions**.

La APK se publica como artifact de la ejecución.

## Base de datos

Las migraciones SQLite están en `migrations/`. La ruta de almacenamiento debe apuntar al directorio privado de la aplicación Android cuando se implemente la inicialización de la base de datos.

## Próximo paso

Definir el propósito y los flujos funcionales de la aplicación para diseñar el esquema SQLite y las pantallas definitivas.
