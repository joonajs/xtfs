fn main() {
    // Ensure rust-embed re-embeds updated frontend bundles whenever web/dist changes
    println!("cargo:rerun-if-changed=web/dist");
    println!("cargo:rerun-if-changed=web/dist/index.html");
}
