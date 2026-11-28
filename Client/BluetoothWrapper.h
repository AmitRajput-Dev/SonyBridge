#pragma once

#include "IBluetoothConnector.h"
#include "CommandSerializer.h"
#include "Constants.h"
#include <memory>
#include <vector>
#include <string>
#include <mutex>


//Thread-safety: This class is thread-safe.
class BluetoothWrapper
{
public:
	enum class AckPolicy { Required, AllowDisconnectAfterWrite };
	BluetoothWrapper(std::unique_ptr<IBluetoothConnector> connector);

	BluetoothWrapper(const BluetoothWrapper&) = delete;
	BluetoothWrapper& operator=(const BluetoothWrapper&) = delete;

	BluetoothWrapper(BluetoothWrapper&& other) noexcept;
	BluetoothWrapper& operator=(BluetoothWrapper&& other) noexcept;

	// dataType selects the command table: DATA_MDR (0x0c, table 1) or DATA_MDR_NO2 (0x0e, table 2).
	// The two tables are separate command spaces - the same opcode means different things in each.
	int sendCommand(const std::vector<char>& bytes, DATA_TYPE dataType = DATA_TYPE::DATA_MDR,
		AckPolicy ackPolicy = AckPolicy::Required);

	// Sends an inquiry command and returns the payload of the first response of the same dataType whose
	// command id (payload[0]) matches retCommandId, skipping the ACK and any unrelated notifications. When
	// retSubType is >= 0, payload[1] must also match it (for multiplexed command families that share one opcode).
	Buffer sendCommandAndReadResponse(const std::vector<char>& bytes, unsigned char retCommandId, int retSubType = -1,
		DATA_TYPE dataType = DATA_TYPE::DATA_MDR);

	bool isConnected() noexcept;
	//Try to connect to the headphones
	void connect(const std::string& addr);
	void disconnect() noexcept;

	std::vector<BluetoothDevice> getConnectedDevices();

	//Only valid after a successful connect().
	SonyProtocolVersion getProtocolVersion() noexcept;

private:
	void _resetFraming() noexcept;
	int _writeFrame(Buffer& frame);
	int _sendCommandFrame(const std::vector<char>& bytes, DATA_TYPE dataType);
	void _waitForAck();
	//Reads and parses exactly one framed message from the connector (replaying buffered leftover bytes first).
	CommandSerializer::Message _readMessage();

	std::unique_ptr<IBluetoothConnector> _connector;
	std::mutex _connectorMtx;
	unsigned int _seqNumber = 0;
	//Bytes read past the current message's END_MARKER in a single recv() call - a recv() can return more
	//than one framed message back-to-back, so these are replayed on the next _waitForAck() instead of dropped.
	Buffer _leftoverBytes;
};
