#pragma once

#include <string>
#include <vector>
#include "IBluetoothConnector.h"

// The preferred address is local to the signed-in user. Only consider devices
// returned by Windows as connected, never pair or dial an arbitrary address.
class AutoConnect
{
public:
	std::string preferred;
	double nextScan = 0;
	bool paused = false;

	bool due(double now) const { return !preferred.empty() && now >= nextScan; }

	const BluetoothDevice* choose(const std::vector<BluetoothDevice>& devices, double now)
	{
		if (preferred.empty()) return nullptr;
		for (const auto& device : devices)
		{
			if (device.mac != preferred) continue;
			if (paused || now < retryAfter) return nullptr;
			retryAfter = now + 10;
			return &device;
		}
		// A manual disconnect lasts until Windows sees the headset go away.
		paused = false;
		retryAfter = 0;
		return nullptr;
	}

private:
	double retryAfter = 0;
};
