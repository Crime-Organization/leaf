fn main() {
    // Sem isto, trocar o ícone não refaz o programa, e ele sai com o antigo.
    println!("cargo:rerun-if-changed=icons");
    tauri_build::build()
}
