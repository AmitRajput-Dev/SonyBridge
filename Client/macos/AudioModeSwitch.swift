import CoreAudio
import Foundation

enum HeadphoneOutput {
    case inactive, otherFormat, stereo

    static func current(for address: String) -> Self {
        // macOS publishes separate Bluetooth input and output devices. Re-resolve the output
        // on each sample because changing priority can remove and recreate it.
        let uid = (address.replacingOccurrences(of: ":", with: "-").uppercased() + ":output") as CFString
        var key = Unmanaged.passUnretained(uid)
        var device = AudioDeviceID(kAudioObjectUnknown)
        var size = UInt32(MemoryLayout.size(ofValue: device))
        var property = AudioObjectPropertyAddress(mSelector: kAudioHardwarePropertyTranslateUIDToDevice,
                                                   mScope: kAudioObjectPropertyScopeGlobal,
                                                   mElement: kAudioObjectPropertyElementMain)
        let status = withExtendedLifetime(uid) {
            AudioObjectGetPropertyData(AudioObjectID(kAudioObjectSystemObject), &property,
                                       UInt32(MemoryLayout.size(ofValue: key)), &key, &size, &device)
        }
        guard status == noErr, device != kAudioObjectUnknown else { return .inactive }

        var running: UInt32 = 0
        property.mSelector = kAudioDevicePropertyDeviceIsRunningSomewhere
        size = UInt32(MemoryLayout.size(ofValue: running))
        guard AudioObjectGetPropertyData(device, &property, 0, nil, &size, &running) == noErr,
              running != 0 else { return .inactive }

        property.mSelector = kAudioDevicePropertyStreams
        property.mScope = kAudioDevicePropertyScopeOutput
        guard AudioObjectGetPropertyDataSize(device, &property, 0, nil, &size) == noErr, size > 0 else { return .inactive }
        var streams = [AudioStreamID](repeating: 0, count: Int(size) / MemoryLayout<AudioStreamID>.stride)
        guard AudioObjectGetPropertyData(device, &property, 0, nil, &size, &streams) == noErr else { return .inactive }

        property.mSelector = kAudioStreamPropertyPhysicalFormat
        property.mScope = kAudioObjectPropertyScopeGlobal
        for stream in streams {
            var format = AudioStreamBasicDescription()
            size = UInt32(MemoryLayout.size(ofValue: format))
            if AudioObjectGetPropertyData(stream, &property, 0, nil, &size, &format) == noErr,
               format.mChannelsPerFrame >= 2, format.mSampleRate >= 44100 {
                return .stereo
            }
        }
        return .otherFormat
    }
}

// The write and playback have separate lifetimes. An ACK can arrive before stereo even goes away.
final class AudioModeSwitch {
    let address: String
    private let wasPlaying: Bool
    private var leftStereo: Bool
    private var deadline: TimeInterval?

    init(address: String, initialOutput: HeadphoneOutput) {
        self.address = address
        wasPlaying = initialOutput != .inactive
        leftStereo = initialOutput != .stereo
    }

    func writeSucceeded(at uptime: TimeInterval) {
        // Stop waiting if playback moves elsewhere or the headphones are put away mid-switch.
        deadline = uptime + 20
    }

    func isFinished(output: HeadphoneOutput, at uptime: TimeInterval) -> Bool {
        if output != .stereo { leftStereo = true }
        guard let deadline = deadline else { return false }
        return !wasPlaying || (leftStereo && output == .stereo) || uptime >= deadline
    }
}
