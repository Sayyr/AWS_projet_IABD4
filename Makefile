build-ConnectFunction:
	cargo zigbuild --release --target aarch64-unknown-linux-gnu -p connect
	cp target/aarch64-unknown-linux-gnu/release/connect $(ARTIFACTS_DIR)/bootstrap
