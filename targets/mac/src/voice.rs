// A story's voice on this Mac: AVAudioPlayer, which plays the gallery's .m4a and tells the time it is at, so the
// voice can be the clock (FORMAT.md section 8).
use objc::runtime::{Object, BOOL, NO};
use objc::{class, msg_send, sel, sel_impl};
use std::{ffi::CString, path::Path};

pub struct Voice(*mut Object);

impl Voice {
    pub fn open(path: &Path) -> Option<Voice> {
        let s = CString::new(path.to_str()?).ok()?;
        if !path.is_file() { return None; }
        unsafe {
            let ns: *mut Object = msg_send![class!(NSString), stringWithUTF8String: s.as_ptr()];
            let url: *mut Object = msg_send![class!(NSURL), fileURLWithPath: ns];
            let p: *mut Object = msg_send![class!(AVAudioPlayer), alloc];
            let p: *mut Object = msg_send![p, initWithContentsOfURL: url error: std::ptr::null_mut::<*mut Object>()];
            if p.is_null() { return None; }
            let _: BOOL = msg_send![p, prepareToPlay];
            Some(Voice(p))
        }
    }
    pub fn play(&self) { unsafe { let _: BOOL = msg_send![self.0, play]; } }
    pub fn pause(&self) { unsafe { let _: () = msg_send![self.0, pause]; } }
    pub fn playing(&self) -> bool { unsafe { let b: BOOL = msg_send![self.0, isPlaying]; b != NO } }
    pub fn time(&self) -> f64 { unsafe { msg_send![self.0, currentTime] } }
    pub fn set_time(&self, t: f64) { unsafe { let _: () = msg_send![self.0, setCurrentTime: t]; } }
    pub fn duration(&self) -> f64 { unsafe { msg_send![self.0, duration] } }
}

impl Drop for Voice {
    fn drop(&mut self) { unsafe { let _: () = msg_send![self.0, stop]; let _: () = msg_send![self.0, release]; } }
}

#[cfg(test)]
mod tests {
    #[test]
    fn a_gallery_voice_plays_and_seeks() {
        let v = super::Voice::open(&std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("../../gallery/why-caches-are-fast.m4a")).expect("AVAudioPlayer opens the .m4a");
        assert!(v.duration() > 1.0);
        v.set_time(2.5); assert!((v.time() - 2.5).abs() < 0.05, "seek landed at {}", v.time());
        assert!(super::Voice::open(std::path::Path::new("/nonexistent.m4a")).is_none());
    }
}
