"""요청을 보내지 않은 브라우저 연결이 검사 서버 전체를 막지 않는지 확인한다."""
from pathlib import Path
import socket, tempfile, time, unittest, urllib.request
from unittest.mock import patch
import verify


class BrowserServerTests(unittest.TestCase):
    def test_unfinished_connection_does_not_block_page(self):
        with tempfile.TemporaryDirectory() as root, patch.object(verify, "PORT", 0), patch.object(verify, "WEB", root):
            Path(root, "index.html").write_text("ready", encoding="utf-8")
            server = verify.serve()
            port = server.server_address[1]
            idle = socket.create_connection(("127.0.0.1", port), timeout=2)
            try:
                idle.sendall(b"G")  # 먼저 받은 연결은 HTTP 요청이 완성될 때까지 기다린다.
                time.sleep(0.05)
                with urllib.request.urlopen("http://127.0.0.1:%d/index.html" % port, timeout=2) as response:
                    self.assertEqual(response.read(), b"ready")
            finally:
                idle.sendall(b"ET /index.html HTTP/1.0\r\n\r\n")
                while idle.recv(4096):
                    pass
                idle.close()
                server.shutdown()
                server.server_close()


if __name__ == "__main__":
    unittest.main()
