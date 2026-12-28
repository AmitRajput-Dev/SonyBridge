#include "../windows/AutoConnect.h"
#include <cassert>

int main()
{
	AutoConnect policy;
	const BluetoothDevice target{"Same name", "00:00:00:00:00:01"};
	const BluetoothDevice other{"Same name", "00:00:00:00:00:02"};
	const std::vector<BluetoothDevice> both{other, target};

	assert(!policy.due(0));
	assert(!policy.choose(both, 0));
	policy.preferred = target.mac;
	assert(policy.due(0));
	assert(!policy.choose({other}, 0));
	assert(policy.choose(both, 1) == &both[1]);
	assert(!policy.choose(both, 4));
	assert(policy.choose(both, 11) == &both[1]);

	policy.paused = true;
	assert(!policy.choose(both, 30));
	assert(!policy.choose({other}, 31));
	assert(policy.choose(both, 32) == &both[1]);
	policy.preferred.clear();
	assert(!policy.choose(both, 60));
}
