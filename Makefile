build-ConnectFunction:
	cargo zigbuild --release --target aarch64-unknown-linux-gnu -p connect
	cp target/aarch64-unknown-linux-gnu/release/connect $(ARTIFACTS_DIR)/bootstrap

build-DisconnectFunction:
	cargo zigbuild --release --target aarch64-unknown-linux-gnu -p disconnect
	cp target/aarch64-unknown-linux-gnu/release/disconnect $(ARTIFACTS_DIR)/bootstrap

build-JoinRoomFunction:
	cargo zigbuild --release --target aarch64-unknown-linux-gnu -p join_room
	cp target/aarch64-unknown-linux-gnu/release/join_room $(ARTIFACTS_DIR)/bootstrap

build-SendMessageFunction:
	cargo zigbuild --release --target aarch64-unknown-linux-gnu -p send_message
	cp target/aarch64-unknown-linux-gnu/release/send_message $(ARTIFACTS_DIR)/bootstrap

build-ArchiveFunction:
	cargo zigbuild --release --target aarch64-unknown-linux-gnu -p archive
	cp target/aarch64-unknown-linux-gnu/release/archive $(ARTIFACTS_DIR)/bootstrap
