"""Static checks for the USB-only default and sketch timing. No physical I/O."""
from pathlib import Path
import re
import unittest

BASE = Path(__file__).resolve().parents[1] / "hardware" / "DrainNode"


class FirmwareContract(unittest.TestCase):
    def test_public_defaults(self):
        secrets = (BASE / "Secrets.example.h").read_text(encoding="utf8")
        self.assertIn('DIRECT_HTTPS=false', secrets)
        for name in ['WIFI_NAME', 'WIFI_PASSWORD', 'DEVICE_TOKEN']:
            self.assertIn(name+'[]=""', secrets)
        config = (BASE / "Config.h").read_text(encoding="utf8")
        for setting in ['PULSES_PER_LITRE=0.0','MOUNT_CM=0.0','ECHO_VERIFIED=false','MAX_DEPTH_CM=0.0']:
            self.assertIn(setting, config)

    def test_sketch_timing(self):
        code = re.sub(r'\s+', '', (BASE / "DrainNode.ino").read_text(encoding='utf8'))
        self.assertIn('SAMPLE_MS=5000', (BASE/'Config.h').read_text(encoding='utf8'))
        self.assertIn('digitalWrite(TRIGGER_PIN,LOW);delayMicroseconds(3);'
                      'digitalWrite(TRIGGER_PIN,HIGH);delayMicroseconds(10);'
                      'digitalWrite(TRIGGER_PIN,LOW);', code)
        self.assertIn('pulseIn(ECHO_PIN,HIGH,30000UL)',code)
        self.assertIn('attachInterrupt(digitalPinToInterrupt(FLOW_IN),pulse,RISING)',code)
        self.assertIn('volume.update(count,elapsed,PULSES_PER_LITRE)',code)
