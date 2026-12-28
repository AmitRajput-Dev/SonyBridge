#include <stdio.h>
#include <iostream>
#include <memory>
#include "WindowsBluetoothConnector.h"
#include "CommandSerializer.h"
#include "BluetoothWrapper.h"

#include "WindowsGUI.h"

int main(int argc, char** argv)
{
	bool tray = false, minimized = false;
	for (int i = 1; i < argc; ++i)
	{
		if (std::string(argv[i]) == "--tray") tray = true;
		if (std::string(argv[i]) == "--minimized") minimized = true;
	}
	if (HWND existing = FindWindowW(APP_NAME_W, nullptr))
	{
		if (GetPropW(existing, L"SonyBridgeTray"))
		{
			if (!minimized)
			{
				ShowWindow(existing, SW_RESTORE);
				SetForegroundWindow(existing);
			}
			return 0;
		}
	}
	std::cout << "Initializing... If can't see the GUI, something has gone wrong." << std::endl;
	try
	{
		std::unique_ptr<IBluetoothConnector> connector = std::make_unique<WindowsBluetoothConnector>();
		BluetoothWrapper wrap(std::move(connector));
		EnterGUIMainLoop(std::move(wrap), tray || minimized, minimized);
	}
	catch (const std::exception& e)
	{
		DisplayErrorMessagebox(e.what());
	}
}

