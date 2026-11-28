@main
struct AudioModeSwitchTests {
    static func main() {
        let playing = AudioModeSwitch(address: "test", initialOutput: .stereo)
        playing.writeSucceeded(at: 1)
        precondition(!playing.isFinished(output: .stereo, at: 1), "The original stereo stream is still active")
        precondition(!playing.isFinished(output: .otherFormat, at: 2), "Voice audio is still active")
        precondition(!playing.isFinished(output: .inactive, at: 9), "Stereo has not started playing")
        precondition(playing.isFinished(output: .stereo, at: 10))

        let earlyDrop = AudioModeSwitch(address: "test", initialOutput: .stereo)
        precondition(!earlyDrop.isFinished(output: .inactive, at: 1))
        precondition(!earlyDrop.isFinished(output: .stereo, at: 2), "The write is still pending")
        earlyDrop.writeSucceeded(at: 3)
        precondition(earlyDrop.isFinished(output: .stereo, at: 3))

        let idle = AudioModeSwitch(address: "test", initialOutput: .inactive)
        idle.writeSucceeded(at: 1)
        precondition(idle.isFinished(output: .inactive, at: 1))

        let removed = AudioModeSwitch(address: "test", initialOutput: .stereo)
        removed.writeSucceeded(at: 3)
        precondition(!removed.isFinished(output: .inactive, at: 10))
        precondition(removed.isFinished(output: .inactive, at: 23), "A missing output must not leave the bar running")
        print("Audio mode switch tests passed")
    }
}
