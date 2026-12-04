#include "LinuxBluetoothConnector.h"

#include <cstddef>
#include <cstdio>
#include <iostream>
#include <stdio.h>
#include <unistd.h>

#include <string.h>
#include <ctype.h>
#include <stdlib.h>

#include <sys/socket.h>
#include <sys/time.h>
#include <cerrno>
#include <bluetooth/bluetooth.h>
#include <bluetooth/rfcomm.h>

#include "DBusHelper.h"

static bool isDisconnectedSocketError(int error)
{
  return error == ECONNRESET || error == ECONNABORTED || error == ENOTCONN || error == EPIPE;
}

LinuxBluetoothConnector::LinuxBluetoothConnector()
{
}
LinuxBluetoothConnector::~LinuxBluetoothConnector()
{
  //onclose event
  if (isConnected())
  {
    disconnect();
  }
}

int LinuxBluetoothConnector::recv(char *buf, size_t length)
{
  ssize_t bytesRead = ::read(this->_socket, buf, length);
  if (bytesRead < 0)
  {
    if (isDisconnectedSocketError(errno))
      throw BluetoothDisconnected("The headphones closed the connection.", true);
    // A recv timeout (SO_RCVTIMEO) is expected while probing optional features: report it as recoverable
    // WITHOUT forcing a disconnect so an unanswered GET just hides that feature instead of dropping the link.
    if (errno == EAGAIN || errno == EWOULDBLOCK)
    {
      throw RecoverableException("recv timed out", false);
    }
    throw RecoverableException(std::string("Couldn't recv: ") + strerror(errno), true);
  }
  return (int)bytesRead;
}

int LinuxBluetoothConnector::send(char *buf, size_t length)
{
  ssize_t written = ::send(this->_socket, buf, length, MSG_NOSIGNAL);
  if (written < 0)
  {
    if (isDisconnectedSocketError(errno))
      throw BluetoothDisconnected("The headphones closed the connection.", true);
    throw RecoverableException(std::string("Couldn't send: ") + strerror(errno), true);
  }
  return static_cast<int>(written);
}

void LinuxBluetoothConnector::connect(const std::string &addrStr)
{

  printf("connecting to %s\n", addrStr.c_str());
  struct sockaddr_rc addr = {0};
  int status;
  const char *dest = addrStr.c_str();

  // allocate a socket
  this->_socket = ::socket(AF_BLUETOOTH, SOCK_STREAM, BTPROTO_RFCOMM);

  uint32_t linkmode = RFCOMM_LM_AUTH | RFCOMM_LM_ENCRYPT;
  int sl = sizeof(linkmode);
  setsockopt(this->_socket, SOL_RFCOMM, RFCOMM_LM, &linkmode, sl);

  // Bound recv so capability probing can't block forever (matches the 2.5s macOS timeout).
  struct timeval recvTimeout = {2, 500000};
  setsockopt(this->_socket, SOL_SOCKET, SO_RCVTIMEO, &recvTimeout, sizeof(recvTimeout));

  // set the connection parameters (who to connect to)
  addr.rc_family = AF_BLUETOOTH;
  // try the v1 service UUID first, then fall back to the v2 (newer-generation) UUID.
  uint8_t channel = sdp_getServiceChannel(addrStr.c_str(), SERVICE_UUID_IN_BYTES);
  this->_protocolVersion = SonyProtocolVersion::V1;
  if (channel == 0)
  {
    channel = sdp_getServiceChannel(addrStr.c_str(), SERVICE_UUID_V2_IN_BYTES);
    this->_protocolVersion = SonyProtocolVersion::V2;
  }
  if (channel == 0)
  {
    throw RecoverableException("Couldn't find the Sony service record on this device (neither protocol version) - is this a supported headset?", true);
  }
  printf("channel: %d\n", channel);
  addr.rc_channel = channel;
  str2ba(dest, &addr.rc_bdaddr);

  // connect to server
  status = ::connect(this->_socket, (struct sockaddr *)&addr, sizeof(addr));

  if (status < 0)
  {
    throw RecoverableException("Error: could not connect to bluetooth socket", true);
  }
  this->_connected = true;
}

std::vector<BluetoothDevice> LinuxBluetoothConnector::getConnectedDevices()
{

  std::vector<BluetoothDevice> res;

  DBusConnection *connection = dbus_open_system_bus();
  if (NULL == connection)
  {
    return res;
  }

  std::vector<std::string> adapter_paths = dbus_list_adapters(connection);
  for (auto &adapter : adapter_paths)
  {
    printf("%s\n", adapter.c_str());
    std::string name = dbus_get_property(connection, adapter.c_str(), "Name");
    std::string address = dbus_get_property(connection, adapter.c_str(), "Address");
    res.push_back({.name = name, .mac = address});
  }

  return res;
}

void LinuxBluetoothConnector::disconnect() noexcept
{
  // close connection
  if (this->_socket != -1)
  {
    ::close(this->_socket);
    this->_socket = -1;
  }
  this->_connected = false;
  printf("closed\n");
}

bool LinuxBluetoothConnector::isConnected() noexcept
{
  return this->_connected;
}

SonyProtocolVersion LinuxBluetoothConnector::getProtocolVersion() noexcept
{
  return this->_protocolVersion;
}
