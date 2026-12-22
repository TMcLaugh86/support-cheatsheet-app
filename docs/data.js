/* Auto-generated offline dataset from Google Drive: Support cheatsheet */
window.CHEATSHEET_DATA = {
  "meta": {
    "appTitle": "Support Cheatsheet",
    "version": "1.0.0",
    "sourceFolder": "Support cheatsheet (Google Drive)",
    "docsIncluded": [
      "Software & Systems Support Troubleshooting Cheat Sheet",
      "Software Support & Incident Triage Cheat Sheet (+ Appendix A Stack Runbooks)",
      "2nd-Line Linux, Bash, Networking & Cloud Troubleshooting",
      "1st-to-2nd Line Troubleshooting Checklist",
      "1st-to-2nd Line Ticket Escalation Template & Anti-Ping-Pong Rulebook"
    ]
  },
  "goldenLoop": [
    {
      "step": "1. Blast Radius",
      "objective": "Single user, single node, cluster, or entire subnet",
      "linux": "who; hostname -I",
      "windows": "query user; Get-NetIPAddress"
    },
    {
      "step": "2. Recent Delta",
      "objective": "Upstream deployments, config changes, OS patches",
      "linux": "last; grep -i upgraded /var/log/dpkg.log",
      "windows": "Get-HotFix | Sort-Object InstalledOn -Desc"
    },
    {
      "step": "3. Core Exhaustion",
      "objective": "Memory saturation, CPU spikes, disk full, inode drain",
      "linux": "uptime; free -m; df -h; df -i",
      "windows": "Get-Process | Sort-Object CPU -Desc; Get-PSDrive"
    },
    {
      "step": "4. Log Triangulation",
      "objective": "Capture immediate failure messages and stack traces",
      "linux": "journalctl -xe --no-pager -n 50",
      "windows": "Get-WinEvent -FilterHashtable @{LogName='System'; Level=1,2} -MaxEvents 20"
    },
    {
      "step": "5. Rollback Target",
      "objective": "Establish safe state before applying modifications",
      "linux": "cp -p config.cfg config.cfg.bak_$(date +%s)",
      "windows": "Copy-Item config.cfg config.cfg.bak_$(Get-Date -Format yyyyMMddHHmmss)"
    }
  ],
  "goldenRules": [
    {
      "title": "Rule 1: Blast Radius First",
      "detail": "Establish failure boundaries before issuing commands. Never run global wildcard scripts, untargeted restarts, or bulk state flushes in production environments."
    },
    {
      "title": "Rule 2: Read-Only Prior to Mutation",
      "detail": "Collect diagnostic footprints first. Mutation obscures active failure states, invalidates transient logs, and destroys non-persisted stack frames."
    },
    {
      "title": "Rule 3: Treat Logs as Untrusted Input",
      "detail": "Sanitize inputs, paths, and headers from log outputs. Never pipe raw user input directly into executable shell subshells (eval, bash execution)."
    },
    {
      "title": "Rule 4: Capture Evidence Before Restarts",
      "detail": "Dump thread stacks, process tables, and open socket states prior to initiating system service restarts."
    }
  ],
  "readOnlySnapshot": [
    {
      "objective": "Active Network Sockets",
      "command": "ss -tulpn"
    },
    {
      "objective": "Process & Memory Snapshot",
      "command": "ps aux --sort=-%mem | head -n 15"
    },
    {
      "objective": "Real-Time System Logs",
      "command": "journalctl -xe --no-pager -n 100"
    },
    {
      "objective": "Block Storage Capacity",
      "command": "df -hT && df -i"
    },
    {
      "objective": "Deleted Open File Handles",
      "command": "lsof +L1"
    }
  ],
  "masqueradeTraps": [
    {
      "looksLike": "\"Disk is full\" (No space left)",
      "actuallyIs": "Inode exhaustion or deleted open file",
      "cliTell": "df -i",
      "note": "df -i shows 100% IUse%, or lsof +L1 lists a huge (deleted) log file."
    },
    {
      "looksLike": "\"Remote server/port is down\"",
      "actuallyIs": "Bound to 127.0.0.1 or stateless NACL block",
      "cliTell": "ss -tulnp",
      "note": "ss -tulnp shows 127.0.0.1:PORT instead of 0.0.0.0:PORT."
    },
    {
      "looksLike": "\"App bug / broken script\"",
      "actuallyIs": "CRLF (\\r\\n) endings or missing dir +x",
      "cliTell": "head -n 1 script.sh | cat -A",
      "note": "Prints ^M$, or namei -l flags missing execute (x) bit on parent dir."
    },
    {
      "looksLike": "\"Network congestion / flaky VPN\"",
      "actuallyIs": "MTU / PMTUD blackhole",
      "cliTell": "ping -M do -s 1472 -c 3 8.8.8.8",
      "note": "Fails with Message too long / packet loss above MTU ceiling."
    },
    {
      "looksLike": "\"Code regression after deploy\"",
      "actuallyIs": "OOM Kill or expired IAM/secret token",
      "cliTell": "dmesg -T | grep -i \"killed process\"",
      "note": "Kernel OOM killer terminated worker, or 403 on cloud metadata/API call."
    }
  ],
  "severityMatrix": [
    {
      "level": "P1",
      "definition": "Critical: Complete production outage, revenue halting, core workflow blocked. Zero workarounds.",
      "response": "< 15 minutes",
      "cadence": "Every 30 minutes"
    },
    {
      "level": "P2",
      "definition": "Major: Significant degraded performance, high-priority service failing. Unstable workaround.",
      "response": "< 30 minutes",
      "cadence": "Every 60 minutes"
    },
    {
      "level": "P3",
      "definition": "Minor: Non-critical feature broken; business operations continuing. Viable workaround exists.",
      "response": "< 4 hours",
      "cadence": "Once daily"
    },
    {
      "level": "P4",
      "definition": "Informational: Minor UI glitch, documentation error, general technical query.",
      "response": "< 24 hours",
      "cadence": "Weekly / On-Release"
    }
  ],
  "playbooks": [
    {
      "id": "pb-1-1",
      "code": "1.1",
      "category": "Network & DNS",
      "os": [
        "linux",
        "windows"
      ],
      "title": "\"No Internet\" or \"Site Can't Be Reached\" (DNS vs. Routing vs. Firewall)",
      "symptom": "Endpoint cannot access an internal service or external domain. Returns Could not resolve host, Network is unreachable, or ERR_NAME_NOT_RESOLVED.",
      "triage": [
        {
          "label": "Step A — IP Connectivity (Linux)",
          "os": "linux",
          "cmd": "ping -c 3 1.1.1.1",
          "note": "If this works, routing works."
        },
        {
          "label": "Step A — IP Connectivity (Windows)",
          "os": "windows",
          "cmd": "Test-NetConnection -ComputerName 1.1.1.1",
          "note": "Confirms L3 routing."
        },
        {
          "label": "Step B — DNS Resolution (Linux)",
          "os": "linux",
          "cmd": "dig +short api.domain.com && cat /etc/resolv.conf",
          "note": "Test resolution and local resolvers."
        },
        {
          "label": "Step B — DNS Resolution (Windows)",
          "os": "windows",
          "cmd": "nslookup api.domain.com 8.8.8.8; Get-DnsClientServerAddress",
          "note": "Compare against 8.8.8.8."
        },
        {
          "label": "Step C — Path Tracing (Linux)",
          "os": "linux",
          "cmd": "traceroute -T -p 443 api.domain.com",
          "note": "Identify packet drops."
        },
        {
          "label": "Step C — Path Tracing (Windows)",
          "os": "windows",
          "cmd": "tracert -d api.domain.com",
          "note": "Identify transit drops."
        }
      ],
      "fix": [
        {
          "label": "Flush DNS Cache (Linux)",
          "os": "linux",
          "cmd": "sudo resolvectl flush-caches"
        },
        {
          "label": "Flush DNS Cache (Windows)",
          "os": "windows",
          "cmd": "Clear-DnsClientCache"
        },
        {
          "label": "Set Fallback DNS (Windows)",
          "os": "windows",
          "cmd": "Set-DnsClientServerAddress -InterfaceAlias \"Ethernet\" -ServerAddresses (\"1.1.1.1\",\"8.8.8.8\")"
        },
        {
          "label": "Add Missing Gateway (Linux)",
          "os": "linux",
          "cmd": "sudo ip route add default via <GATEWAY_IP> dev eth0"
        }
      ],
      "verify": [
        {
          "label": "Verify HTTPS (Linux)",
          "os": "linux",
          "cmd": "curl -Iv https://api.domain.com --connect-timeout 5",
          "note": "Expect HTTP 200/301/302."
        },
        {
          "label": "Verify HTTPS (Windows)",
          "os": "windows",
          "cmd": "Invoke-WebRequest -Uri https://api.domain.com -UseBasicParsing",
          "note": "Expect HTTP 200/301/302."
        }
      ]
    },
    {
      "id": "pb-1-2",
      "code": "1.2",
      "category": "Network & DNS",
      "os": [
        "linux",
        "windows"
      ],
      "title": "Port Conflict / \"Address Already in Use\" (EADDRINUSE)",
      "symptom": "Application fails on startup: bind: address already in use or listen EADDRINUSE: bind 0.0.0.0:8080.",
      "triage": [
        {
          "label": "Find Rogue PID (Linux)",
          "os": "linux",
          "cmd": "sudo ss -tulpn | grep :8080 || sudo lsof -i :8080"
        },
        {
          "label": "Find Rogue PID (Windows)",
          "os": "windows",
          "cmd": "netstat -ano | findstr :8080",
          "note": "Then run Get-Process -Id <PID>."
        }
      ],
      "fix": [
        {
          "label": "Inspect PID First (Linux)",
          "os": "linux",
          "cmd": "ps aux | grep <PID>",
          "note": "Warning: confirm PID before killing to prevent data loss."
        },
        {
          "label": "Graceful Kill then Force (Linux)",
          "os": "linux",
          "cmd": "sudo kill -15 <PID> && sleep 10 || sudo kill -9 <PID>"
        },
        {
          "label": "Terminate PID (Windows)",
          "os": "windows",
          "cmd": "Stop-Process -Id <PID> -Force",
          "note": "Or rebind app config to a free port (e.g. 8081)."
        }
      ],
      "verify": [
        {
          "label": "Verify Clean Port Bind (Linux)",
          "os": "linux",
          "cmd": "ss -tulpn | grep :8080",
          "note": "Ensure systemd has Restart=on-failure and no overlapping ports."
        }
      ]
    },
    {
      "id": "pb-1-3",
      "code": "1.3",
      "category": "Network & DNS",
      "os": [
        "linux",
        "windows"
      ],
      "title": "Connection Refused vs. Connection Timed Out",
      "symptom": "Client requests fail with ECONNREFUSED (instant TCP RST) or ETIMEDOUT (hangs 30–120s silently).",
      "triage": [
        {
          "label": "Refused — Check Listener (Linux)",
          "os": "linux",
          "cmd": "sudo ss -tlpn | grep :<PORT>",
          "note": "Packet reached host; nothing listening or firewall sent RST."
        },
        {
          "label": "Timeout — Test Port (Linux)",
          "os": "linux",
          "cmd": "nc -zv -w 5 <TARGET_IP> <PORT>"
        },
        {
          "label": "Timeout — Test Port (Windows)",
          "os": "windows",
          "cmd": "Test-NetConnection -ComputerName <TARGET_IP> -Port <PORT>"
        },
        {
          "label": "Inspect Firewall Drops (Linux)",
          "os": "linux",
          "cmd": "sudo iptables -L -n -v | grep DROP; sudo ufw status verbose"
        },
        {
          "label": "Inspect Firewall Blocks (Windows)",
          "os": "windows",
          "cmd": "Get-NetFirewallRule -Enabled True -Action Block"
        }
      ],
      "fix": [
        {
          "label": "Start Listener (Linux)",
          "os": "linux",
          "cmd": "sudo systemctl start <service_name>",
          "note": "Ensure bind is 0.0.0.0, not strictly 127.0.0.1."
        },
        {
          "label": "Allow Port UFW (Linux)",
          "os": "linux",
          "cmd": "sudo ufw allow from <SOURCE_IP> to any port <PORT> proto tcp"
        },
        {
          "label": "Allow Port firewalld (Linux)",
          "os": "linux",
          "cmd": "sudo firewall-cmd --permanent --add-port=<PORT>/tcp && sudo firewall-cmd --reload"
        },
        {
          "label": "Allow Port Firewall (Windows)",
          "os": "windows",
          "cmd": "New-NetFirewallRule -DisplayName \"AppPort\" -Direction Inbound -LocalPort <PORT> -Protocol TCP -Action Allow"
        }
      ],
      "verify": [
        {
          "label": "Verify From Client",
          "os": "linux",
          "cmd": "curl -I http://<TARGET_IP>:<PORT> --connect-timeout 5",
          "note": "Add automated port probes to synthetic monitoring."
        }
      ]
    },
    {
      "id": "pb-1-4",
      "code": "1.4",
      "category": "Network & DNS",
      "os": [
        "linux"
      ],
      "title": "SSL/TLS Certificate Expired, Untrusted, or Mismatch",
      "symptom": "SSL_ERROR_EXPIRED_CERT_DATE, CERT_HAS_EXPIRED, or curl: (60) unable to get local issuer certificate.",
      "triage": [
        {
          "label": "Inspect Live Cert Dates",
          "os": "linux",
          "cmd": "echo | openssl s_client -servername domain.com -connect domain.com:443 2>/dev/null | openssl x509 -noout -dates -subject -issuer"
        },
        {
          "label": "Inspect Full Cert Chain",
          "os": "linux",
          "cmd": "openssl s_client -showcerts -servername domain.com -connect domain.com:443"
        },
        {
          "label": "Check Local Cert File",
          "os": "linux",
          "cmd": "openssl x509 -in /etc/ssl/certs/app.crt -noout -enddate"
        }
      ],
      "fix": [
        {
          "label": "Renew Let's Encrypt",
          "os": "linux",
          "cmd": "sudo certbot renew --dry-run && sudo certbot renew"
        },
        {
          "label": "Backup & Reload Nginx",
          "os": "linux",
          "cmd": "sudo cp /etc/ssl/certs/bundle.crt /etc/ssl/certs/bundle.crt.bak && sudo nginx -t && sudo systemctl reload nginx",
          "note": "Ensure fullchain.pem includes intermediates. Apache: sudo apachectl configtest && sudo systemctl reload apache2."
        }
      ],
      "verify": [
        {
          "label": "Verify Expiry & Renewal Timer",
          "os": "linux",
          "cmd": "curl -Iv https://domain.com 2>&1 | grep \"expire date\" && systemctl list-timers | grep certbot"
        }
      ]
    },
    {
      "id": "pb-1-5",
      "code": "1.5",
      "category": "Network & DNS",
      "os": [
        "linux",
        "windows"
      ],
      "title": "VPN Connected but Internal Resources Unreachable (Split-Tunnel / Routing)",
      "symptom": "User connects to WireGuard, OpenVPN, or AnyConnect, but internal subnets (e.g. 10.50.0.0/16) fail to ping or load.",
      "triage": [
        {
          "label": "Inspect Routes (Linux)",
          "os": "linux",
          "cmd": "ip route show"
        },
        {
          "label": "Inspect Routes & DNS (Windows)",
          "os": "windows",
          "cmd": "Get-NetRoute -DestinationPrefix \"10.50.0.0/*\"; Get-DnsClientServerAddress"
        }
      ],
      "fix": [
        {
          "label": "Add Missing Route (Linux)",
          "os": "linux",
          "cmd": "sudo ip route add 10.50.0.0/16 dev tun0",
          "note": "Use wg0 for WireGuard."
        },
        {
          "label": "Add Missing Route (Windows)",
          "os": "windows",
          "cmd": "route add 10.50.0.0 mask 255.255.0.0 <VPN_GATEWAY_IP> metric 25"
        },
        {
          "label": "Prioritise VPN Metric (Windows)",
          "os": "windows",
          "cmd": "Set-NetIPInterface -InterfaceAlias \"VPN Connection\" -InterfaceMetric 15",
          "note": "Flush DNS if needed: ipconfig /flushdns."
        }
      ],
      "verify": [
        {
          "label": "Trace Over VPN (Linux)",
          "os": "linux",
          "cmd": "traceroute 10.50.1.10",
          "note": "Confirm first hop enters VPN tunnel."
        },
        {
          "label": "Trace Over VPN (Windows)",
          "os": "windows",
          "cmd": "tracert -d 10.50.1.10"
        }
      ]
    },
    {
      "id": "pb-2-1",
      "code": "2.1",
      "category": "Services & Crashes",
      "os": [
        "linux",
        "windows"
      ],
      "title": "Service Failed to Start or Stuck in Crash Loop (activating / failed)",
      "symptom": "Systemd shows failed (Result: exit-code) or continuously toggles in activating (auto-restart).",
      "triage": [
        {
          "label": "Inspect Unit Status & Logs (Linux)",
          "os": "linux",
          "cmd": "sudo systemctl status <service_name>.service -l --no-pager && sudo journalctl -u <service_name>.service -e -n 100 --no-pager"
        },
        {
          "label": "Check SCM Events (Windows)",
          "os": "windows",
          "cmd": "Get-WinEvent -FilterHashtable @{LogName='System'; ProviderName='Service Control Manager'} -MaxEvents 10"
        }
      ],
      "fix": [
        {
          "label": "Reset Failed, Reload & Start (Linux)",
          "os": "linux",
          "cmd": "sudo systemctl reset-failed <service_name>.service && sudo systemctl daemon-reload && sudo systemctl start <service_name>.service",
          "note": "Validate config first (nginx -t, sshd -t)."
        },
        {
          "label": "Force Restart Service (Windows)",
          "os": "windows",
          "cmd": "Restart-Service -Name <ServiceName> -Force"
        }
      ],
      "verify": [
        {
          "label": "Verify Active Stability (Linux)",
          "os": "linux",
          "cmd": "systemctl is-active <service_name>.service",
          "note": "Wait 30s and confirm uptime increases without restarts."
        }
      ]
    },
    {
      "id": "pb-2-2",
      "code": "2.2",
      "category": "Services & Crashes",
      "os": [
        "linux"
      ],
      "title": "Application Slow / High Latency / Hung Threads",
      "symptom": "Responses degrade from milliseconds to tens of seconds while CPU and Memory appear normal.",
      "triage": [
        {
          "label": "Profile Syscalls (5s)",
          "os": "linux",
          "cmd": "sudo strace -p <PID> -c",
          "note": "Look for high futex, epoll_wait, or blocking I/O."
        },
        {
          "label": "JVM Thread Dump",
          "os": "linux",
          "cmd": "jstack -l <PID> > /tmp/threaddump.txt",
          "note": "Check for BLOCKED states."
        },
        {
          "label": "Check Open FDs vs Limit",
          "os": "linux",
          "cmd": "sudo lsof -p <PID> | wc -l && cat /proc/<PID>/limits | grep \"open files\""
        }
      ],
      "fix": [
        {
          "label": "Reload Connection Pools / Cycle Worker",
          "os": "linux",
          "cmd": "sudo systemctl reload-or-restart <service_name>",
          "note": "Raise LimitNOFILE=65535 in systemd drop-in if FD-bound."
        }
      ],
      "verify": [
        {
          "label": "Benchmark Health Latency",
          "os": "linux",
          "cmd": "curl -o /dev/null -s -w 'Total Time: %{time_total}s\\n' http://localhost:8080/health"
        }
      ]
    },
    {
      "id": "pb-2-3",
      "code": "2.3",
      "category": "Services & Crashes",
      "os": [
        "linux"
      ],
      "title": "Permission Denied (EACCES) on Files, Sockets, or Ports (< 1024)",
      "symptom": "Daemon crashes with bind() failed: Permission denied, EACCES, or cannot read its config/socket.",
      "triage": [
        {
          "label": "Check Ownership & SELinux",
          "os": "linux",
          "cmd": "ls -ld /path/to/socket_or_file && getenforce && sudo ausearch -m avc -ts recent"
        }
      ],
      "fix": [
        {
          "label": "Grant Low-Port Capability (<1024)",
          "os": "linux",
          "cmd": "sudo setcap 'cap_net_bind_service=+ep' /path/to/binary"
        },
        {
          "label": "Fix Ownership & Permissions",
          "os": "linux",
          "cmd": "sudo chown -R <service_user>:<service_group> /var/log/app/ /var/run/app/ && sudo chmod 750 /var/log/app/"
        },
        {
          "label": "Restore SELinux Context",
          "os": "linux",
          "cmd": "sudo restorecon -Rv /var/www/html",
          "note": "Add port if needed: sudo semanage port -a -t http_port_t -p tcp <PORT>."
        }
      ],
      "verify": [
        {
          "label": "Test as Service User",
          "os": "linux",
          "cmd": "sudo -u <service_user> /path/to/binary --test && systemctl start <service>"
        }
      ]
    },
    {
      "id": "pb-2-4",
      "code": "2.4",
      "category": "Services & Crashes",
      "os": [
        "linux",
        "windows"
      ],
      "title": "Missing Dependencies, Shared Libraries, or Broken Environment Variables",
      "symptom": "Aborts with error while loading shared libraries: libssl.so.1.1: cannot open shared object file or null env vars.",
      "triage": [
        {
          "label": "Check Shared Libs (Linux)",
          "os": "linux",
          "cmd": "ldd /path/to/binary && LD_DEBUG=libs /path/to/binary 2>&1 | head -n 30"
        },
        {
          "label": "Inspect Running Env (Linux)",
          "os": "linux",
          "cmd": "cat /proc/<PID>/environ | tr '\\0' '\\n'"
        },
        {
          "label": "Inspect Env Vars (Windows)",
          "os": "windows",
          "cmd": "[System.Environment]::GetEnvironmentVariables()"
        }
      ],
      "fix": [
        {
          "label": "Find Missing Package (Ubuntu/Debian)",
          "os": "linux",
          "cmd": "apt-file search libssl.so.1.1",
          "note": "RHEL: dnf provides */libssl.so.1.1."
        },
        {
          "label": "Refresh Dynamic Linker Cache",
          "os": "linux",
          "cmd": "echo \"/usr/local/lib\" | sudo tee /etc/ld.so.conf.d/local_libs.conf && sudo ldconfig"
        },
        {
          "label": "Add Env to Systemd",
          "os": "linux",
          "cmd": "sudo systemctl edit <service_name>",
          "note": "Add [Service] Environment=\"NODE_ENV=production\" \"PATH=/usr/local/bin:/usr/bin\"."
        }
      ],
      "verify": [
        {
          "label": "Verify All Libs Resolve",
          "os": "linux",
          "cmd": "ldd /path/to/binary"
        }
      ]
    },
    {
      "id": "pb-3-1",
      "code": "3.1",
      "category": "Storage & Filesystem",
      "os": [
        "linux"
      ],
      "title": "\"No Space Left on Device\" (ENOSPC) — Disk Full",
      "symptom": "Apps fail to write logs, databases drop transactions, writes fail with ENOSPC.",
      "triage": [
        {
          "label": "Check Mounts & Top Dirs",
          "os": "linux",
          "cmd": "df -h && sudo du -xh / | sort -rh | head -n 15"
        },
        {
          "label": "Find Deleted Open Files",
          "os": "linux",
          "cmd": "sudo lsof +L1"
        }
      ],
      "fix": [
        {
          "label": "Safely Truncate Active Log",
          "os": "linux",
          "cmd": "sudo truncate -s 0 /var/log/app/bloated_output.log",
          "note": "Avoid rm on active logs."
        },
        {
          "label": "Release Held Deleted File",
          "os": "linux",
          "cmd": "sudo systemctl restart <service_holding_file>"
        },
        {
          "label": "Clean Packages & Journal",
          "os": "linux",
          "cmd": "sudo apt-get clean && sudo journalctl --vacuum-time=3d",
          "note": "RHEL: sudo dnf clean all."
        }
      ],
      "verify": [
        {
          "label": "Confirm <80% Disk Usage",
          "os": "linux",
          "cmd": "df -h",
          "note": "Configure /etc/logrotate.d/ retention policies."
        }
      ]
    },
    {
      "id": "pb-3-2",
      "code": "3.2",
      "category": "Storage & Filesystem",
      "os": [
        "linux"
      ],
      "title": "\"No Space Left\" When df -h Shows Free Space (Inode Exhaustion)",
      "symptom": "No space left on device despite tens of gigabytes free in df -h.",
      "triage": [
        {
          "label": "Check Inodes & Top File-Count Dirs",
          "os": "linux",
          "cmd": "df -ih && sudo find / -xdev -printf '%h\\n' | sort | uniq -c | sort -k 1 -n | tail -n 15"
        }
      ],
      "fix": [
        {
          "label": "Purge Stale Sessions Safely",
          "os": "linux",
          "cmd": "sudo find /var/lib/php/sessions -type f -name \"sess_*\" -mtime +7 -delete",
          "note": "Never use rm * (fails with Argument list too long). Maildrop: sudo find /var/spool/postfix/maildrop -type f -delete."
        }
      ],
      "verify": [
        {
          "label": "Confirm Inodes <70%",
          "os": "linux",
          "cmd": "df -ih"
        }
      ]
    },
    {
      "id": "pb-3-3",
      "code": "3.3",
      "category": "Storage & Filesystem",
      "os": [
        "linux"
      ],
      "title": "Read-Only Filesystem (EROFS) or Corrupted Mount",
      "symptom": "Filesystem abruptly switches to read-only. Commands fail with Read-only file system.",
      "triage": [
        {
          "label": "Check RO Mounts & Kernel Errors",
          "os": "linux",
          "cmd": "mount | grep \"ro,\" && sudo dmesg -T | grep -E -i \"error|abort|journal|remounting ro\""
        }
      ],
      "fix": [
        {
          "label": "Attempt Clean Remount",
          "os": "linux",
          "cmd": "sudo mount -o remount,rw /mountpoint"
        },
        {
          "label": "Unmount & Repair Non-Root FS",
          "os": "linux",
          "cmd": "sudo umount /dev/sdb1 && sudo fsck -yf /dev/sdb1 && sudo mount -a",
          "note": "Warning: NEVER run fsck on a mounted RW partition. Root FS: sudo touch /forcefsck && sudo reboot."
        }
      ],
      "verify": [
        {
          "label": "Write Test & SMART Check",
          "os": "linux",
          "cmd": "touch /mountpoint/write_test && rm /mountpoint/write_test && sudo smartctl -H /dev/sdX"
        }
      ]
    },
    {
      "id": "pb-3-4",
      "code": "3.4",
      "category": "Storage & Filesystem",
      "os": [
        "linux"
      ],
      "title": "High Disk I/O Wait (iowait) Slowing Entire System",
      "symptom": "System sluggish; low %user CPU but >30% %wa I/O wait in top.",
      "triage": [
        {
          "label": "Check I/O Wait & Top Writers",
          "os": "linux",
          "cmd": "vmstat 1 5 && sudo iotop -oPa -d 2",
          "note": "Alternative: sudo pidstat -d 1 5."
        }
      ],
      "fix": [
        {
          "label": "Throttle Aggressive Job to Idle I/O",
          "os": "linux",
          "cmd": "sudo ionice -c 3 -p <PID>"
        },
        {
          "label": "Tune Dirty Memory Flush Ratios",
          "os": "linux",
          "cmd": "sudo sysctl -w vm.dirty_background_ratio=5 && sudo sysctl -w vm.dirty_ratio=10",
          "note": "Or kill non-DB runaway task: sudo kill -15 <PID>."
        }
      ],
      "verify": [
        {
          "label": "Confirm %util <80%",
          "os": "linux",
          "cmd": "iostat -xz 1 5"
        }
      ]
    },
    {
      "id": "pb-4-1",
      "code": "4.1",
      "category": "CPU & Memory",
      "os": [
        "linux",
        "windows"
      ],
      "title": "High CPU Usage / Runaway Process",
      "symptom": "Load average exceeds logical cores; CPU utilization >95%.",
      "triage": [
        {
          "label": "Top CPU Processes (Linux)",
          "os": "linux",
          "cmd": "ps aux --sort=-%cpu | head -n 10 && mpstat -P ALL 1 3"
        },
        {
          "label": "Top CPU Processes (Windows)",
          "os": "windows",
          "cmd": "Get-Process | Sort-Object CPU -Descending | Select-Object -First 10 Id, ProcessName, CPU, WorkingSet"
        }
      ],
      "fix": [
        {
          "label": "Lower Priority Without Killing (Linux)",
          "os": "linux",
          "cmd": "sudo renice -n 19 -p <PID>"
        },
        {
          "label": "Cap CPU at 50% (Linux)",
          "os": "linux",
          "cmd": "sudo cpulimit -p <PID> -l 50 &"
        },
        {
          "label": "Terminate Runaway (Linux)",
          "os": "linux",
          "cmd": "sudo kill -15 <PID> && sleep 5 || sudo kill -9 <PID>"
        },
        {
          "label": "Terminate Runaway (Windows)",
          "os": "windows",
          "cmd": "Stop-Process -Id <PID> -Force"
        }
      ],
      "verify": [
        {
          "label": "Verify Load Drop (Linux)",
          "os": "linux",
          "cmd": "uptime && top -b -n 1 | head -n 12"
        }
      ]
    },
    {
      "id": "pb-4-2",
      "code": "4.2",
      "category": "CPU & Memory",
      "os": [
        "linux"
      ],
      "title": "Out of Memory (OOMKilled) / Severe Swap Thrashing",
      "symptom": "Services die unexpectedly with no app stack traces; kernel kills highest memory users.",
      "triage": [
        {
          "label": "Check OOM Logs & RSS Consumers",
          "os": "linux",
          "cmd": "sudo dmesg -T | grep -E -i \"oom-killer|killed process\" && free -h && ps -eo pid,ppid,cmd,%mem,--sort=-%mem | head -n 15"
        }
      ],
      "fix": [
        {
          "label": "Emergency Cache Flush",
          "os": "linux",
          "cmd": "sync; echo 3 | sudo tee /proc/sys/vm/drop_caches",
          "note": "Warning: avoid during peak production disk writes."
        },
        {
          "label": "Add Emergency 2G Swapfile",
          "os": "linux",
          "cmd": "sudo fallocate -l 2G /swapfile_temp && sudo chmod 600 /swapfile_temp && sudo mkswap /swapfile_temp && sudo swapon /swapfile_temp",
          "note": "Tune -Xmx / --max-old-space-size / worker pools."
        }
      ],
      "verify": [
        {
          "label": "Monitor Memory & Set Unit Cap",
          "os": "linux",
          "cmd": "free -m",
          "note": "Set MemoryMax=4G in systemd unit."
        }
      ]
    },
    {
      "id": "pb-4-3",
      "code": "4.3",
      "category": "CPU & Memory",
      "os": [
        "linux"
      ],
      "title": "Zombie (Z) or Uninterruptible Sleep (D) Processes",
      "symptom": "High load average despite low CPU/RAM; processes in Z or D state.",
      "triage": [
        {
          "label": "List Z/D Processes & Wait Channel",
          "os": "linux",
          "cmd": "ps -eo pid,ppid,state,wchan:20,cmd | awk '$3 ~ /^[ZD]/'"
        }
      ],
      "fix": [
        {
          "label": "Signal Parent to Reap Zombie",
          "os": "linux",
          "cmd": "sudo kill -CHLD <PARENT_PPID>",
          "note": "kill -9 does NOT work on zombies. If ignored: sudo kill -15 <PARENT_PPID>."
        },
        {
          "label": "Force Unmount Hung NFS (D-State)",
          "os": "linux",
          "cmd": "sudo umount -f -l /mnt/remote_share",
          "note": "If hardware deadlocked: sudo systemctl reboot."
        }
      ],
      "verify": [
        {
          "label": "Confirm Zero Z/D Processes",
          "os": "linux",
          "cmd": "ps -eo pid,state,cmd | grep -E \" [ZD] \""
        }
      ]
    },
    {
      "id": "pb-5-1",
      "code": "5.1",
      "category": "Auth & Access",
      "os": [
        "linux"
      ],
      "title": "SSH Connection Refused, Timed Out, or Permission denied (publickey)",
      "symptom": "SSH fails with Connection refused, Operation timed out, or Permission denied (publickey).",
      "triage": [
        {
          "label": "Verbose Client Trace",
          "os": "linux",
          "cmd": "ssh -vvv -i ~/.ssh/id_rsa user@remote.host"
        },
        {
          "label": "Server SSH Logs & Key Perms",
          "os": "linux",
          "cmd": "sudo journalctl -u ssh -u sshd -e -n 50 --no-pager && ls -ld ~/.ssh && ls -la ~/.ssh/authorized_keys"
        }
      ],
      "fix": [
        {
          "label": "Fix Strict SSH Permissions",
          "os": "linux",
          "cmd": "chmod 700 ~/.ssh && chmod 600 ~/.ssh/authorized_keys && chown -R $USER:$USER ~/.ssh",
          "note": "Check port 22 firewall/SG. Emergency console only: temporary PasswordAuthentication yes then revert."
        }
      ],
      "verify": [
        {
          "label": "Non-Interactive Key Test",
          "os": "linux",
          "cmd": "ssh -i ~/.ssh/id_rsa user@remote.host -o BatchMode=yes uptime"
        }
      ]
    },
    {
      "id": "pb-5-2",
      "code": "5.2",
      "category": "Auth & Access",
      "os": [
        "linux",
        "windows"
      ],
      "title": "Account Lockouts, Expired Passwords, or Broken Sudo/Admin Rights",
      "symptom": "Account locked due to failed logins, Authentication failure, or user is not in the sudoers file.",
      "triage": [
        {
          "label": "Check Lockout & Groups (Linux)",
          "os": "linux",
          "cmd": "sudo faillock --user <username>; sudo chage -l <username>; id <username>"
        },
        {
          "label": "Check AD Lockout (Windows)",
          "os": "windows",
          "cmd": "Get-ADUser -Identity <username> -Properties LockedOut, PasswordExpired | Select-Object Name, LockedOut, PasswordExpired"
        }
      ],
      "fix": [
        {
          "label": "Unlock & Grant Sudo (Linux)",
          "os": "linux",
          "cmd": "sudo faillock --user <username> --reset && sudo usermod -aG sudo <username>",
          "note": "RHEL: wheel group. Always edit /etc/sudoers with visudo only."
        },
        {
          "label": "Unlock AD Account (Windows)",
          "os": "windows",
          "cmd": "Unlock-ADAccount -Identity <username>"
        }
      ],
      "verify": [
        {
          "label": "Verify Sudo (Linux)",
          "os": "linux",
          "cmd": "sudo -u <username> sudo -v"
        },
        {
          "label": "Verify Unlocked (Windows)",
          "os": "windows",
          "cmd": "(Get-ADUser -Identity <username> -Properties LockedOut).LockedOut"
        }
      ]
    },
    {
      "id": "pb-5-3",
      "code": "5.3",
      "category": "Auth & Access",
      "os": [
        "linux"
      ],
      "title": "HTTP 401 Unauthorized vs. HTTP 403 Forbidden on Web Apps & APIs",
      "symptom": "401 = missing/expired/invalid credentials. 403 = authenticated, but RBAC/IP/filesystem permission denied.",
      "triage": [
        {
          "label": "Inspect Headers & Proxy Logs",
          "os": "linux",
          "cmd": "curl -Iv https://app.domain.com/endpoint -H \"Authorization: Bearer <TOKEN>\" && sudo tail -n 50 /var/log/nginx/access.log | grep -E \" (401|403) \""
        }
      ],
      "fix": [
        {
          "label": "401 — Decode JWT & Check NTP Clock",
          "os": "linux",
          "cmd": "jq -R 'split(\".\") | .[1] | @base64d | fromjson' <<< \"<JWT>\" && chronyc tracking",
          "note": "Clock drift breaks SAML/OIDC/JWT."
        },
        {
          "label": "403 — Fix Web Asset Permissions",
          "os": "linux",
          "cmd": "sudo chmod 755 /var/www/html && sudo chown -R www-data:www-data /var/www/html",
          "note": "Also check Nginx IP allow/deny rules."
        }
      ],
      "verify": [
        {
          "label": "Verify 200 OK",
          "os": "linux",
          "cmd": "curl -s -o /dev/null -w \"%{http_code}\\n\" -H \"Authorization: Bearer <TOKEN>\" https://app.domain.com/endpoint"
        }
      ]
    },
    {
      "id": "pb-6-1",
      "code": "6.1",
      "category": "Databases & Web",
      "os": [
        "linux"
      ],
      "title": "HTTP 502 Bad Gateway or 504 Gateway Timeout (Nginx / Reverse Proxy)",
      "symptom": "Nginx cannot reach backend (502: 111 Connection refused) or backend hangs too long (504: 110 Timed out).",
      "triage": [
        {
          "label": "Inspect Nginx Error Log & Upstream Health",
          "os": "linux",
          "cmd": "sudo tail -n 50 /var/log/nginx/error.log && systemctl status <upstream_app> && curl -I http://127.0.0.1:<APP_PORT>/health"
        }
      ],
      "fix": [
        {
          "label": "502 — Restart Backend / Fix Socket Perms",
          "os": "linux",
          "cmd": "sudo systemctl restart <upstream_app> && sudo chown www-data:www-data /run/app.sock"
        },
        {
          "label": "504 — Raise Proxy Timeouts & Reload",
          "os": "linux",
          "cmd": "sudo nginx -t && sudo systemctl reload nginx",
          "note": "Set proxy_connect_timeout 60s; proxy_send_timeout 120s; proxy_read_timeout 120s;"
        }
      ],
      "verify": [
        {
          "label": "Verify HTTP 200",
          "os": "linux",
          "cmd": "curl -I https://domain.com"
        }
      ]
    },
    {
      "id": "pb-6-2",
      "code": "6.2",
      "category": "Databases & Web",
      "os": [
        "linux"
      ],
      "title": "SQLite database is locked or WAL Bloat",
      "symptom": "sqlite3.OperationalError: database is locked or .db-wal grows to gigabytes.",
      "triage": [
        {
          "label": "Check Lock Holders & WAL Size",
          "os": "linux",
          "cmd": "sudo lsof /path/to/database.db* && ls -lh /path/to/database.db*"
        }
      ],
      "fix": [
        {
          "label": "Kill Stale Holder & Checkpoint WAL",
          "os": "linux",
          "cmd": "sudo kill -15 <STALE_PID>; sqlite3 /path/to/database.db \"PRAGMA journal_mode=WAL; PRAGMA wal_checkpoint(TRUNCATE);\""
        }
      ],
      "verify": [
        {
          "label": "Verify WAL Reset & Write Test",
          "os": "linux",
          "cmd": "ls -lh /path/to/database.db-wal && sqlite3 /path/to/database.db \"CREATE TABLE IF NOT EXISTS _test (id INT); DROP TABLE _test;\""
        }
      ]
    },
    {
      "id": "pb-6-3",
      "code": "6.3",
      "category": "Databases & Web",
      "os": [
        "linux"
      ],
      "title": "PostgreSQL Connection Pool Exhausted (too many clients) or Slow Queries",
      "symptom": "FATAL: remaining connection slots are reserved or FATAL: sorry, too many clients already.",
      "triage": [
        {
          "label": "Check Active Connections & Max",
          "os": "linux",
          "cmd": "sudo -u postgres psql -c \"SELECT count(*), state FROM pg_stat_activity GROUP BY state;\" && sudo -u postgres psql -c \"SHOW max_connections;\""
        },
        {
          "label": "Top 5 Longest Queries",
          "os": "linux",
          "cmd": "sudo -u postgres psql -c \"SELECT pid, now() - query_start AS duration, query FROM pg_stat_activity WHERE state != 'idle' ORDER BY duration DESC LIMIT 5;\""
        }
      ],
      "fix": [
        {
          "label": "Cancel Query Gracefully",
          "os": "linux",
          "cmd": "sudo -u postgres psql -c \"SELECT pg_cancel_backend(<PID>);\""
        },
        {
          "label": "Force Terminate Hung Backend",
          "os": "linux",
          "cmd": "sudo -u postgres psql -c \"SELECT pg_terminate_backend(<PID>);\"",
          "note": "Long-term: deploy PgBouncer or tune max_connections."
        }
      ],
      "verify": [
        {
          "label": "Confirm Connection Headroom",
          "os": "linux",
          "cmd": "sudo -u postgres psql -c \"SELECT count(*) FROM pg_stat_activity;\""
        }
      ]
    },
    {
      "id": "pb-7-1",
      "code": "7.1",
      "category": "Containers",
      "os": [
        "linux"
      ],
      "title": "Container Exits Immediately (Exited 1 / 137 / 127)",
      "symptom": "127 = entrypoint not found / CRLF endings; 137 = SIGKILL / OOMKilled; 1 = app crash / bad config.",
      "triage": [
        {
          "label": "Inspect Exit Code & Logs",
          "os": "linux",
          "cmd": "docker ps -a --filter \"name=<container_name>\" && docker logs --tail 100 <container_name>"
        }
      ],
      "fix": [
        {
          "label": "137 — Confirm OOMKilled",
          "os": "linux",
          "cmd": "docker inspect <container_name> --format '{{.State.OOMKilled}}'",
          "note": "Raise mem_limit in Compose if true."
        },
        {
          "label": "127 — Fix CRLF & Exec Bit",
          "os": "linux",
          "cmd": "dos2unix entrypoint.sh && chmod +x entrypoint.sh"
        },
        {
          "label": "Debug Shell Without Entrypoint",
          "os": "linux",
          "cmd": "docker run --rm -it --entrypoint /bin/sh <image_name>"
        }
      ],
      "verify": [
        {
          "label": "Start & Verify Healthy",
          "os": "linux",
          "cmd": "docker start <container_name> && docker ps"
        }
      ]
    },
    {
      "id": "pb-7-2",
      "code": "7.2",
      "category": "Containers",
      "os": [
        "linux"
      ],
      "title": "Container Cannot Reach Host Service or External Network",
      "symptom": "Container fails DNS resolution or gets Connection refused trying to reach a host DB.",
      "triage": [
        {
          "label": "Test DNS & IP Forwarding",
          "os": "linux",
          "cmd": "docker exec -it <container_name> ping -c 2 1.1.1.1 && docker exec -it <container_name> nslookup google.com && sysctl net.ipv4.ip_forward"
        }
      ],
      "fix": [
        {
          "label": "Enable IP Forwarding",
          "os": "linux",
          "cmd": "echo \"net.ipv4.ip_forward=1\" | sudo tee -a /etc/sysctl.conf && sudo sysctl -p",
          "note": "Use --add-host=host.docker.internal:host-gateway (never 127.0.0.1) and bind host service to 0.0.0.0. Set fallback DNS in /etc/docker/daemon.json."
        }
      ],
      "verify": [
        {
          "label": "Probe Host & Internet From Container",
          "os": "linux",
          "cmd": "docker exec -it <container_name> nc -zv host.docker.internal <PORT>"
        }
      ]
    },
    {
      "id": "pb-8-1",
      "code": "8.1",
      "category": "Windows Endpoints",
      "os": [
        "windows"
      ],
      "title": "Windows App Frozen, Corrupted Profile, or Broken Windows Update",
      "symptom": "App Not Responding, profile fails to sign in, or Windows Update fails with 0x80070002 / 0x800f081f.",
      "triage": [
        {
          "label": "Check Application Hang Events & SFC",
          "os": "windows",
          "cmd": "Get-WinEvent -FilterHashtable @{LogName='Application'; ProviderName='Application Hang'} -MaxEvents 5 | Format-List; sfc /verifyonly"
        }
      ],
      "fix": [
        {
          "label": "Kill Frozen Process Tree",
          "os": "windows",
          "cmd": "Stop-Process -Name \"<process_name>\" -Force"
        },
        {
          "label": "Repair Image & System Files",
          "os": "windows",
          "cmd": "DISM /Online /Cleanup-Image /RestoreHealth; sfc /scannow"
        },
        {
          "label": "Reset Windows Update Cache",
          "os": "windows",
          "cmd": "Stop-Service -Name wuauserv, cryptSvc, bits -Force; Remove-Item -Path \"C:\\Windows\\SoftwareDistribution\" -Recurse -Force; Start-Service -Name wuauserv, cryptSvc, bits"
        }
      ],
      "verify": [
        {
          "label": "Confirm Zero Integrity Violations",
          "os": "windows",
          "cmd": "sfc /verifyonly"
        }
      ]
    },
    {
      "id": "pb-8-2",
      "code": "8.2",
      "category": "Windows Endpoints",
      "os": [
        "windows"
      ],
      "title": "Mapped Network Drives / SMB Shares Failing to Connect",
      "symptom": "The system cannot find the path specified, Access is Denied, or infinite credential prompts.",
      "triage": [
        {
          "label": "Test Port 445 & Inspect Sessions",
          "os": "windows",
          "cmd": "Test-NetConnection -ComputerName <FILE_SERVER> -Port 445; net use; cmdkey /list"
        }
      ],
      "fix": [
        {
          "label": "Flush Mappings, Creds & Remap",
          "os": "windows",
          "cmd": "net use * /delete /y; cmdkey /delete:targetname=<FILE_SERVER>; Restart-Service -Name LanmanWorkstation -Force"
        },
        {
          "label": "Remap Persistently",
          "os": "windows",
          "cmd": "net use Z: \\\\<FILE_SERVER>\\<SHARE> /user:<DOMAIN>\\<USER> * /persistent:yes"
        }
      ],
      "verify": [
        {
          "label": "Verify Share Access",
          "os": "windows",
          "cmd": "Get-ChildItem -Path Z:\\"
        }
      ]
    },
    {
      "id": "pb-8-3",
      "code": "8.3",
      "category": "Windows Endpoints",
      "os": [
        "windows"
      ],
      "title": "Printing / Peripheral / USB Serial Device Not Responding",
      "symptom": "Print jobs stuck Printing/Error; USB-to-Serial COM ports vanish or return Cannot open port.",
      "triage": [
        {
          "label": "Check Spooler, Jobs & COM Ports",
          "os": "windows",
          "cmd": "Get-Service -Name Spooler; Get-PrintJob -PrinterName \"<Printer_Name>\"; Get-PnpDevice -Class \"Ports\" -Status OK"
        }
      ],
      "fix": [
        {
          "label": "Purge Hung Print Spooler",
          "os": "windows",
          "cmd": "Stop-Service -Name Spooler -Force; Remove-Item -Path \"$env:SystemRoot\\System32\\spool\\PRINTERS\\*\" -Force; Start-Service -Name Spooler"
        },
        {
          "label": "Cycle USB-to-Serial Driver",
          "os": "windows",
          "cmd": "Get-PnpDevice -FriendlyName \"*USB-to-Serial*\" | Disable-PnpDevice -Confirm:$false; Get-PnpDevice -FriendlyName \"*USB-to-Serial*\" | Enable-PnpDevice -Confirm:$false"
        }
      ],
      "verify": [
        {
          "label": "Send Self-Test Print",
          "os": "windows",
          "cmd": "Out-Printer -InputObject \"Printer Triage Test\" -Name \"<Printer_Name>\""
        }
      ]
    }
  ],
  "decisionTrees": [
    {
      "id": "dt-1",
      "section": "App & Services",
      "os": [
        "linux"
      ],
      "ifTitle": "IF: Application Crash Loop",
      "triage": "systemctl status <service_name> --no-pager -l\njournalctl -u <service_name> -n 100 --no-pager --output=short-precise",
      "blast": "Modifying environment files impacts next boot state.",
      "fix": "vim /etc/<service_name>/config.env\nsystemctl restart <service_name>",
      "verify": "systemctl is-active <service_name> && sleep 5 && systemctl is-active <service_name>",
      "rollback": "git checkout HEAD~1 -- config.env && systemctl restart <service_name>"
    },
    {
      "id": "dt-2",
      "section": "App & Services",
      "os": [
        "linux"
      ],
      "ifTitle": "IF: HTTP 502 / 503 / 504 Bad Gateway / Timeout",
      "triage": "tail -n 50 /var/log/nginx/error.log\ncurl -Iv --connect-timeout 3 http://127.0.0.1:<upstream_port>/health",
      "blast": "Restarting backend pools drops active client connections.",
      "fix": "# 502:\nsystemctl restart <backend_app>\n# 504:\nsed -i 's/proxy_read_timeout .*/proxy_read_timeout 120s;/' /etc/nginx/sites-available/<conf>\nnginx -t && systemctl reload nginx",
      "verify": "curl -s -o /dev/null -w \"%{http_code}\\n\" http://127.0.0.1/health",
      "rollback": "sed -i 's/proxy_read_timeout .*/proxy_read_timeout 60s;/' /etc/nginx/sites-available/<conf> && nginx -s reload"
    },
    {
      "id": "dt-3",
      "section": "App & Services",
      "os": [
        "linux"
      ],
      "ifTitle": "IF: Port Already in Use (EADDRINUSE)",
      "triage": "ss -lptn 'sport = :<port>'\nlsof -i :<port>",
      "blast": "Terminating a process abruptly stops whatever was bound to that port.",
      "fix": "kill -15 <PID> || (sleep 2 && kill -9 <PID>)",
      "verify": "ss -lptn 'sport = :<port>'",
      "rollback": "systemctl start <terminated_service>"
    },
    {
      "id": "dt-4",
      "section": "App & Services",
      "os": [
        "linux"
      ],
      "ifTitle": "IF: Systemd Unit Failing to Start (exit-code)",
      "triage": "systemctl status <service_name>.service\njournalctl -u <service_name>.service -b --no-pager -e",
      "blast": "Modifying systemd service unit definitions impacts startup sequences.",
      "fix": "systemctl daemon-reload\nsystemctl start <service_name>.service",
      "verify": "systemctl is-active <service_name>.service",
      "rollback": "cp /etc/systemd/system/<service_name>.service.bak /etc/systemd/system/<service_name>.service && systemctl daemon-reload"
    },
    {
      "id": "dt-5",
      "section": "App & Services",
      "os": [
        "linux"
      ],
      "ifTitle": "IF: OOM Killer Terminating Processes / Memory Leaks",
      "triage": "dmesg -T | grep -i -E \"oom[-_]killer|killed process\" | tail -n 20\nps -eo pid,ppid,cmd,%mem,%cpu --sort=-%mem | head -n 10",
      "blast": "Restricting worker allocations can trigger queueing bottlenecks.",
      "fix": "sed -i 's/WEB_CONCURRENCY=.*/WEB_CONCURRENCY=2/' /etc/default/<service>\nsystemctl restart <service>",
      "verify": "free -m && vmstat 1 5",
      "rollback": "sed -i 's/WEB_CONCURRENCY=.*/WEB_CONCURRENCY=4/' /etc/default/<service> && systemctl restart <service>"
    },
    {
      "id": "dt-6",
      "section": "App & Services",
      "os": [
        "linux"
      ],
      "ifTitle": "IF: Zombie or Hung Uninterruptible (D-state) Processes",
      "triage": "ps axo stat,ppid,pid,comm | grep -E \"^[DZ]\"",
      "blast": "Sending SIGHUP/SIGTERM to PPID may cycle children processes.",
      "fix": "# Zombie:\nkill -s SIGCHLD <PPID>\n# Hung NFS/IO D-state:\numount -f -l <hung_mount_path>",
      "verify": "ps axo stat,pid,comm | grep -E \"^[DZ]\"",
      "rollback": "systemctl restart <parent_service>"
    },
    {
      "id": "dt-7",
      "section": "Networking",
      "os": [
        "linux"
      ],
      "ifTitle": "IF: DNS Resolution Failure / NXDOMAIN / Stale Cache",
      "triage": "dig +trace <domain.com>\nresolvectl status || systemd-resolve --status",
      "blast": "Clearing local cache temporarily increases DNS latency.",
      "fix": "resolvectl flush-caches\nprintf \"nameserver 1.1.1.1\\nnameserver 8.8.8.8\\n\" > /etc/resolv.conf",
      "verify": "getent hosts <domain.com>",
      "rollback": "systemctl restart systemd-resolved"
    },
    {
      "id": "dt-8",
      "section": "Networking",
      "os": [
        "linux"
      ],
      "ifTitle": "IF: Connection Refused vs. Connection Timed Out",
      "triage": "curl -Iv --connect-timeout 5 https://<destination_ip>:<port>\nnc -zv -w 5 <destination_ip> <port>",
      "blast": "Routing updates can reroute live server transit.",
      "fix": "# Refused: start remote daemon.\n# Timed Out: inspect route/SG:\nip route get <destination_ip>",
      "verify": "nc -zv -w 2 <destination_ip> <port>",
      "rollback": "ip route del <destination_network>"
    },
    {
      "id": "dt-9",
      "section": "Networking",
      "os": [
        "linux"
      ],
      "ifTitle": "IF: Firewall / Security Group Dropping Packets",
      "triage": "iptables -L -n -v | grep -E \"DROP|REJECT\"\nnft list ruleset | grep drop",
      "blast": "Inserting rules changes host accessibility.",
      "fix": "iptables -I INPUT -p tcp -s <trusted_ip> --dport <port> -j ACCEPT",
      "verify": "iptables -C INPUT -p tcp -s <trusted_ip> --dport <port> -j ACCEPT",
      "rollback": "iptables -D INPUT -p tcp -s <trusted_ip> --dport <port> -j ACCEPT"
    },
    {
      "id": "dt-10",
      "section": "Networking",
      "os": [
        "linux"
      ],
      "ifTitle": "IF: SSL/TLS Expired / Chain Mismatch / Clock Skew",
      "triage": "openssl s_client -connect <domain.com>:443 -servername <domain.com> -showcerts < /dev/null 2>&1 | openssl x509 -noout -dates -issuer\ntimedatectl status",
      "blast": "Clock step changes affect token replay checks; cert updates reload web servers.",
      "fix": "certbot renew --force-renewal && nginx -s reload\n# Clock skew:\nsystemctl restart systemd-timesyncd",
      "verify": "openssl s_client -connect <domain.com>:443 2>&1 | grep \"Verify return code: 0\"",
      "rollback": "Revert certificate pointers in virtualhost config and reload web server."
    },
    {
      "id": "dt-11",
      "section": "Networking",
      "os": [
        "linux"
      ],
      "ifTitle": "IF: Network MTU / Packet Loss / High Latency",
      "triage": "ping -M do -s 1472 -c 4 <destination_ip>\nmtr -rwzc 20 <destination_ip>",
      "blast": "Interface MTU change drops active sessions for ~2 seconds.",
      "fix": "ip link set dev <interface_name> mtu 1400",
      "verify": "ping -M do -s 1372 -c 4 <destination_ip>",
      "rollback": "ip link set dev <interface_name> mtu 1500"
    },
    {
      "id": "dt-12",
      "section": "Auth & Perms",
      "os": [
        "linux"
      ],
      "ifTitle": "IF: HTTP 401 Unauthorized vs. HTTP 403 Forbidden",
      "triage": "curl -i -H \"Authorization: Bearer <TOKEN>\" https://<api_endpoint>\npython3 -c \"import jwt, sys; print(jwt.decode(sys.argv[1], options={'verify_signature': False}))\" \"<TOKEN>\"",
      "blast": "Token updates change programmatic access profiles.",
      "fix": "export TOKEN=$(curl -s -X POST https://<auth_server>/oauth/token -d \"grant_type=client_credentials&client_id=<ID>&client_secret=<SECRET>\" | jq -r .access_token)",
      "verify": "curl -s -o /dev/null -w \"%{http_code}\\n\" -H \"Authorization: Bearer $TOKEN\" https://<api_endpoint>",
      "rollback": "Re-assign prior security group or scoped policy ID."
    },
    {
      "id": "dt-13",
      "section": "Auth & Perms",
      "os": [
        "linux"
      ],
      "ifTitle": "IF: Expired or Rotated API Keys / OAuth Secrets",
      "triage": "curl -H \"X-API-Key: <SECRET_KEY>\" https://api.<provider>.com/v1/auth/verify",
      "blast": "Rolling secrets invalidates all clients using prior credential set.",
      "fix": "vault kv get secret/app/production\nsystemctl reload <service_name>",
      "verify": "journalctl -u <service_name> -n 20 | grep -i \"auth success\"",
      "rollback": "Re-enable previous key identifier via provider console."
    },
    {
      "id": "dt-14",
      "section": "Auth & Perms",
      "os": [
        "linux"
      ],
      "ifTitle": "IF: Linux File / Directory Ownership & Permission Denied",
      "triage": "ls -ld /path/to/target/directory\nnamei -l /path/to/target/directory/file.ext",
      "blast": "Overly broad permissions expose files to unprivileged users.",
      "fix": "chown -R <app_user>:<app_group> /path/to/target/directory\nchmod 750 /path/to/target/directory\nchmod 640 /path/to/target/directory/file.ext",
      "verify": "sudo -u <app_user> test -r /path/to/target/directory/file.ext && echo \"SUCCESS\"",
      "rollback": "chown -R root:root /path/to/target/directory"
    },
    {
      "id": "dt-15",
      "section": "Auth & Perms",
      "os": [
        "linux"
      ],
      "ifTitle": "IF: SSH Key Rejection / known_hosts / Agent Issues",
      "triage": "ssh -vvv -i ~/.ssh/id_ed25519 user@<target_host>",
      "blast": "Removing host fingerprints exposes initial setup to MITM risk.",
      "fix": "chmod 700 ~/.ssh && chmod 600 ~/.ssh/id_ed25519 ~/.ssh/authorized_keys\n# If host key changed:\nssh-keygen -R <target_host>",
      "verify": "ssh -q -o BatchMode=yes user@<target_host> \"echo 200\"",
      "rollback": "Restore old ~/.ssh/known_hosts.old entry."
    },
    {
      "id": "dt-16",
      "section": "Auth & Perms",
      "os": [
        "linux"
      ],
      "ifTitle": "IF: CORS Policy Blocks in Web Applications",
      "triage": "curl -s -D - -o /dev/null -X OPTIONS https://<api_domain>/resource -H \"Origin: https://<frontend_domain>\" -H \"Access-Control-Request-Method: GET\"",
      "blast": "Wildcard CORS (*) exposes internal endpoints to CSRF/data leaks.",
      "fix": "# Add in Nginx vhost:\nadd_header 'Access-Control-Allow-Origin' 'https://<frontend_domain>' always;\nnginx -t && nginx -s reload",
      "verify": "curl -I -X OPTIONS https://<api_domain>/resource -H \"Origin: https://<frontend_domain>\" | grep -i \"Access-Control-Allow-Origin\"",
      "rollback": "Remove configuration line and reload proxy server."
    },
    {
      "id": "dt-17",
      "section": "Databases",
      "os": [
        "linux"
      ],
      "ifTitle": "IF: Connection Pool Exhausted / max_connections",
      "triage": "psql -c \"SELECT count(*), state FROM pg_stat_activity GROUP BY state;\"\nmysql -e \"SHOW STATUS LIKE 'Threads_connected'; SHOW VARIABLES LIKE 'max_connections';\"",
      "blast": "Disconnecting active backend sessions drops running user transactions.",
      "fix": "psql -c \"SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE state = 'idle in transaction' AND state_change < current_timestamp - INTERVAL '5 minutes';\"\npsql -c \"ALTER SYSTEM SET max_connections = 300;\"",
      "verify": "psql -c \"SELECT count(*) FROM pg_stat_activity;\"",
      "rollback": "psql -c \"ALTER SYSTEM RESET max_connections;\""
    },
    {
      "id": "dt-18",
      "section": "Databases",
      "os": [
        "linux"
      ],
      "ifTitle": "IF: Slow Queries / Table Locks / Deadlocks",
      "triage": "psql -c \"SELECT pid, now() - query_start AS duration, query FROM pg_stat_activity WHERE state != 'idle' ORDER BY duration DESC LIMIT 5;\"\nmysql -e \"SHOW FULL PROCESSLIST; SHOW ENGINE INNODB STATUS\\G\"",
      "blast": "Canceling active queries rolls back intermediate progress of long tasks.",
      "fix": "psql -c \"SELECT pg_cancel_backend(<PID>);\"\n# Force kill if hung:\npsql -c \"SELECT pg_terminate_backend(<PID>);\"",
      "verify": "Query disappears from pg_stat_activity / SHOW FULL PROCESSLIST.",
      "rollback": "N/A — resubmit optimized query."
    },
    {
      "id": "dt-19",
      "section": "Databases",
      "os": [
        "linux"
      ],
      "ifTitle": "IF: Database Disk Full / WAL Bloat",
      "triage": "du -sh /var/lib/postgresql/data/pg_wal\npsql -c \"SELECT slot_name, active, pg_wal_lsn_diff(pg_current_wal_lsn(), restart_lsn) AS retained_bytes FROM pg_replication_slots;\"",
      "blast": "Dropping inactive replication slots breaks downstream replica sync.",
      "fix": "psql -c \"SELECT pg_drop_replication_slot('<inactive_slot_name>');\"\npsql -c \"CHECKPOINT;\"",
      "verify": "df -h /var/lib/postgresql/data",
      "rollback": "psql -c \"SELECT pg_create_physical_replication_slot('<slot_name>');\""
    },
    {
      "id": "dt-20",
      "section": "Databases",
      "os": [
        "linux"
      ],
      "ifTitle": "IF: Migration Drift / Schema Version Mismatch",
      "triage": "psql -c \"SELECT * FROM schema_migrations ORDER BY version DESC LIMIT 5;\"",
      "blast": "Manual migration state updates can desynchronize code expectations.",
      "fix": "./bin/migrate -path ./migrations -database \"$DATABASE_URL\" force <target_version>",
      "verify": "psql -c \"SELECT version FROM schema_migrations;\"",
      "rollback": "./bin/migrate -path ./migrations -database \"$DATABASE_URL\" step -1"
    },
    {
      "id": "dt-21",
      "section": "Databases",
      "os": [
        "linux"
      ],
      "ifTitle": "IF: Read-Only Filesystem / Corrupted SQLite / DB Lock",
      "triage": "mount | grep \" / \" | grep \"ro,\"\nfuser /path/to/sqlite.db",
      "blast": "Remounting RW on failing disk can worsen underlying storage corruption.",
      "fix": "mount -o remount,rw /\nsqlite3 /path/to/corrupted.db \".recover\" | sqlite3 /path/to/fixed.db",
      "verify": "touch /test_rw && rm /test_rw",
      "rollback": "mount -o remount,ro /"
    },
    {
      "id": "dt-22",
      "section": "Storage",
      "os": [
        "linux"
      ],
      "ifTitle": "IF: Disk Space 100% Full (ENOSPC)",
      "triage": "df -h\ndu -ahx / 2>/dev/null | sort -rh | head -n 20",
      "blast": "Truncating system-critical files crashes daemons writing to them.",
      "fix": ": > /var/log/<runaway_service>/app.log\njournalctl --vacuum-size=500M",
      "verify": "df -h",
      "rollback": "N/A — configure proactive logrotate."
    },
    {
      "id": "dt-23",
      "section": "Storage",
      "os": [
        "linux"
      ],
      "ifTitle": "IF: Inodes 100% Exhausted (Free Space, Zero Inodes)",
      "triage": "df -i\nfind / -xdev -printf '%h\\n' 2>/dev/null | sort | uniq -c | sort -k1 -n | tail -n 15",
      "blast": "Mass deletion permanently deletes queued items.",
      "fix": "find /var/spool/clientmqueue -type f -delete",
      "verify": "df -i",
      "rollback": "Restore session files from snapshot backup if required."
    },
    {
      "id": "dt-24",
      "section": "Storage",
      "os": [
        "linux"
      ],
      "ifTitle": "IF: Deleted-but-Open File Handles Holding Disk Space",
      "triage": "lsof +L1\nlsof | grep '(deleted)'",
      "blast": "Truncating via procfs zeros file immediately without restarting daemon.",
      "fix": ": > /proc/<PID>/fd/<FD_NUMBER>",
      "verify": "df -h && lsof +L1",
      "rollback": "N/A"
    },
    {
      "id": "dt-25",
      "section": "Storage",
      "os": [
        "linux"
      ],
      "ifTitle": "IF: NFS / SMB / External Mount Stale or Unmounted",
      "triage": "timeout 5 stat /mnt/share\ngrep /mnt/share /proc/mounts",
      "blast": "Lazy unmount detaches share immediately; ongoing reads fail.",
      "fix": "umount -f -l /mnt/share\nmount -a -t nfs4",
      "verify": "stat -f -t /mnt/share",
      "rollback": "umount /mnt/share"
    },
    {
      "id": "dt-26",
      "section": "Storage",
      "os": [
        "linux"
      ],
      "ifTitle": "IF: Log Rotation Failure (logrotate)",
      "triage": "logrotate -d /etc/logrotate.conf\ncat /var/lib/logrotate/status",
      "blast": "Forcing rotation rotates all active system logs simultaneously.",
      "fix": "chmod 644 /etc/logrotate.d/* && chown root:root /etc/logrotate.d/*\nlogrotate -f /etc/logrotate.conf",
      "verify": "echo $?",
      "rollback": "Revert problematic file inside /etc/logrotate.d/."
    },
    {
      "id": "dt-27",
      "section": "Containers & K8s",
      "os": [
        "linux"
      ],
      "ifTitle": "IF: CrashLoopBackOff / Exit 137 (OOM) / Exit 1",
      "triage": "kubectl get pods -l app=<app_name> -o wide\nkubectl describe pod <pod_name> | grep -E \"Exit Code|OOMKilled|Reason\"\nkubectl logs <pod_name> --previous --tail=50",
      "blast": "Rolling deployment restarts pods across target deployment.",
      "fix": "# 137 OOM:\nkubectl set resources deployment/<app_name> --limits=memory=2Gi --requests=memory=1Gi\n# Exit 1:\nkubectl rollout restart deployment/<app_name>",
      "verify": "kubectl rollout status deployment/<app_name>",
      "rollback": "kubectl rollout undo deployment/<app_name>"
    },
    {
      "id": "dt-28",
      "section": "Containers & K8s",
      "os": [
        "linux"
      ],
      "ifTitle": "IF: ImagePullBackOff / Registry Auth Failure",
      "triage": "kubectl get events --field-selector involvedObject.name=<pod_name>",
      "blast": "Updating secrets can break concurrent deployments using same key.",
      "fix": "kubectl create secret docker-registry regcred --docker-server=<registry_url> --docker-username=<user> --docker-password=<pass> --dry-run=client -o yaml | kubectl apply -f -",
      "verify": "kubectl get pods -l app=<app_name> -w",
      "rollback": "kubectl set image deployment/<app_name> <container_name>=<previous_working_image>"
    },
    {
      "id": "dt-29",
      "section": "Containers & K8s",
      "os": [
        "linux"
      ],
      "ifTitle": "IF: Container DNS / Bridge Network Isolation",
      "triage": "kubectl exec -it <pod_name> -- nslookup kubernetes.default.svc.cluster.local\ndocker exec -it <container_id> ping -c 2 127.0.0.1",
      "blast": "Restarting CoreDNS drops transient DNS queries inside cluster.",
      "fix": "kubectl rollout restart -n kube-system deployment/coredns",
      "verify": "kubectl exec -it <pod_name> -- curl -k https://kubernetes.default.svc",
      "rollback": "kubectl rollout undo -n kube-system deployment/coredns"
    },
    {
      "id": "dt-30",
      "section": "Containers & K8s",
      "os": [
        "linux"
      ],
      "ifTitle": "IF: Volume Permission Mismatch / Read-Only Mount",
      "triage": "kubectl get pod <pod_name> -o jsonpath='{.spec.securityContext}'\nkubectl exec -it <pod_name> -- mount | grep -i \" /\"",
      "blast": "Adding fsGroup recursively chowns volumes on startup, delaying large pods.",
      "fix": "kubectl patch deployment <app_name> -p '{\"spec\":{\"template\":{\"spec\":{\"securityContext\":{\"fsGroup\":10001}}}}}'",
      "verify": "kubectl exec -it <pod_name> -- touch /data/test && rm /data/test",
      "rollback": "kubectl rollout undo deployment/<app_name>"
    },
    {
      "id": "dt-31",
      "section": "APIs & Webhooks",
      "os": [
        "linux"
      ],
      "ifTitle": "IF: HTTP 429 Too Many Requests / Rate Limiting",
      "triage": "curl -i -H \"Authorization: Bearer <TOKEN>\" https://api.<provider>.com/endpoint",
      "blast": "Enabling backoff slows down outgoing processing queues.",
      "fix": "export API_RATE_LIMIT_DELAY=5\nsystemctl restart worker-queue",
      "verify": "grep -c \"429\" /var/log/app/outbound.log",
      "rollback": "Unset backoff parameter and restart worker queue."
    },
    {
      "id": "dt-32",
      "section": "APIs & Webhooks",
      "os": [
        "linux"
      ],
      "ifTitle": "IF: HTTP 400 / 422 Payload Validation & Encoding Errors",
      "triage": "curl -X POST https://api.<provider>.com/endpoint -H \"Content-Type: application/json\" -d @sample_payload.json -v",
      "blast": "Payload transformations alter saved database records.",
      "fix": "jq . sample_payload.json > /dev/null && echo \"VALID_JSON\"",
      "verify": "Output returns HTTP 200 OK or 201 Created.",
      "rollback": "Re-enable schema validation filter on outgoing pipeline."
    },
    {
      "id": "dt-33",
      "section": "APIs & Webhooks",
      "os": [
        "linux"
      ],
      "ifTitle": "IF: Webhook Delivery Failures / HMAC Signature Mismatch",
      "triage": "openssl dgst -sha256 -hmac \"<WEBHOOK_SECRET>\" /path/to/raw_request_body.txt",
      "blast": "Bypassing HMAC validation creates a critical security vulnerability.",
      "fix": "sed -i 's/bodyParser.json()/bodyParser.raw({type: \"*\\/*\"})/' /etc/webhook-service/app.js\nsystemctl restart webhook-service",
      "verify": "curl -i -X POST -H \"X-Hub-Signature-256: sha256=<HASH>\" --data-binary \"@/path/to/raw_request_body.txt\" http://localhost:8080/webhook",
      "rollback": "git checkout /etc/webhook-service/app.js && systemctl restart webhook-service"
    },
    {
      "id": "dt-34",
      "section": "APIs & Webhooks",
      "os": [
        "linux"
      ],
      "ifTitle": "IF: Upstream Third-Party Outage & Circuit Breaker Fallback",
      "triage": "curl -s https://status.<thirdparty>.com/api/v2/status.json | jq .",
      "blast": "Circuit breaker falls back to stale caches or degraded feature states.",
      "fix": "redis-cli SET \"circuit_breaker:thirdparty_service\" \"OPEN\" EX 3600",
      "verify": "curl -w \"%{time_total}\\n\" http://localhost:8080/checkout",
      "rollback": "redis-cli DEL \"circuit_breaker:thirdparty_service\""
    },
    {
      "id": "dt-35",
      "section": "Client & Endpoint",
      "os": [
        "linux",
        "windows"
      ],
      "ifTitle": "IF: Stale Service Worker / Cached Assets / Broken Session",
      "triage": "navigator.serviceWorker.getRegistrations().then(r => console.log(r));\nconsole.log(localStorage.getItem('AUTH_SESSION'));",
      "blast": "Clearing client state logs user out and drops unsaved drafts.",
      "fix": "navigator.serviceWorker.getRegistrations().then(r => r.forEach(w => w.unregister())); caches.keys().then(k => k.forEach(c => caches.delete(c))); localStorage.clear(); sessionStorage.clear(); window.location.reload(true);",
      "verify": "DevTools Network tab shows HTTP 200 (not from service worker).",
      "rollback": "User re-authenticates to rebuild clean session state."
    },
    {
      "id": "dt-36",
      "section": "Client & Endpoint",
      "os": [
        "linux",
        "windows"
      ],
      "ifTitle": "IF: High CPU/RAM Browser Tab or Electron App Freeze",
      "triage": "# Linux/macOS:\ntop -pid $(pgrep -f \"slack|electron|chrome\")\n# Windows:\nGet-Process | Where-Object {$_.ProcessName -match \"Electron|Chrome\"} | Sort-Object CPU -Descending | Select-Object -First 5",
      "blast": "Force-killing Electron terminates active meetings or unsaved text.",
      "fix": "# Linux/macOS:\nrm -rf ~/.config/<App>/Cache ~/.config/<App>/GPUCache\n# Windows:\nRemove-Item -Recurse -Force \"$env:APPDATA\\<App>\\Cache\"",
      "verify": "ps aux | grep <App>",
      "rollback": "<app_binary> --disable-gpu"
    },
    {
      "id": "dt-37",
      "section": "Client & Endpoint",
      "os": [
        "linux"
      ],
      "ifTitle": "IF: VPN Split-Tunneling / Proxy Conflict",
      "triage": "env | grep -i -E \"http_proxy|https_proxy|all_proxy\"\ntraceroute -m 5 <internal_service_ip>",
      "blast": "Clearing proxy unsets corporate egress compliance.",
      "fix": "unset HTTP_PROXY HTTPS_PROXY all_proxy\nip route add 10.0.0.0/8 dev tun0",
      "verify": "curl -I --connect-timeout 2 http://10.0.0.1",
      "rollback": "ip route del 10.0.0.0/8 dev tun0"
    },
    {
      "id": "dt-38",
      "section": "Client & Endpoint",
      "os": [
        "linux",
        "windows"
      ],
      "ifTitle": "IF: OS Time / NTP Drift Breaking SSO / MFA",
      "triage": "# Linux:\ntimedatectl status\n# Windows:\nw32tm /query /status",
      "blast": "Step time adjustments can disrupt logs and running build tools.",
      "fix": "# Linux:\nsystemctl restart systemd-timesyncd\n# Windows:\nw32tm /resync /force",
      "verify": "timedatectl | grep \"System clock synchronized: yes\"",
      "rollback": "N/A — keep system clocks synchronized."
    },
    {
      "id": "dt-a1",
      "section": "Stack Runbooks",
      "os": [
        "linux"
      ],
      "ifTitle": "FastAPI/Uvicorn — IF: Event-Loop Blocking / Sync I/O Starvation",
      "triage": "py-spy dump --pid $(pgrep -f \"uvicorn\" | head -n 1)\ncurl -w \"Connect: %{time_connect} | TTFB: %{time_starttransfer} | Total: %{time_total}\\n\" -so /dev/null http://127.0.0.1:8000/health",
      "blast": "Adjusting worker count drops keep-alive sockets during recycle.",
      "fix": "sed -i 's/WEB_CONCURRENCY=.*/WEB_CONCURRENCY=4/' /etc/default/fastapi-app\nsystemctl reload-or-restart fastapi-app",
      "verify": "curl -s -o /dev/null -w \"%{http_code}\\n\" --max-time 2 http://127.0.0.1:8000/health",
      "rollback": "sed -i 's/WEB_CONCURRENCY=.*/WEB_CONCURRENCY=2/' /etc/default/fastapi-app && systemctl restart fastapi-app"
    },
    {
      "id": "dt-a2",
      "section": "Stack Runbooks",
      "os": [
        "linux"
      ],
      "ifTitle": "FastAPI/Uvicorn — IF: Errno 98 Address In Use / Stale Child Workers",
      "triage": "ss -lptn 'sport = :8000'\nps -ef | grep -E \"uvicorn|gunicorn\"",
      "blast": "Terminating lingering workers aborts uncommitted in-flight HTTP requests.",
      "fix": "pkill -15 -f \"uvicorn\" || (sleep 2 && pkill -9 -f \"uvicorn\")\nsystemctl restart fastapi-app",
      "verify": "ss -lptn 'sport = :8000'",
      "rollback": "systemctl restart fastapi-app"
    },
    {
      "id": "dt-a3",
      "section": "Stack Runbooks",
      "os": [
        "linux"
      ],
      "ifTitle": "FastAPI — IF: HTTP 422 Pydantic v2 Mismatch / Missing .env",
      "triage": "journalctl -u fastapi-app -n 50 --no-pager | grep -i -E \"ValidationError|KeyError\"\ncurl -X POST http://127.0.0.1:8000/api/v1/endpoint -H \"Content-Type: application/json\" -d \"{}\" -s | jq .",
      "blast": "Sourcing environment changes requires restarting the application.",
      "fix": "grep -v '^#' /etc/fastapi-app/prod.env | grep -E \"DATABASE_URL|SECRET_KEY\"\nsystemctl restart fastapi-app",
      "verify": "curl -X POST http://127.0.0.1:8000/api/v1/endpoint -H \"Content-Type: application/json\" -d @valid_payload.json -o /dev/null -s -w \"%{http_code}\\n\"",
      "rollback": "git checkout HEAD~1 -- /etc/fastapi-app/prod.env && systemctl restart fastapi-app"
    },
    {
      "id": "dt-a4",
      "section": "Stack Runbooks",
      "os": [
        "linux"
      ],
      "ifTitle": "SQLite WAL — IF: database is locked or Runaway -wal/-shm Growth",
      "triage": "ls -lh /var/lib/app/*.db*\nfuser /var/lib/app/production.db",
      "blast": "TRUNCATE checkpoint acquires an EXCLUSIVE lock momentarily.",
      "fix": "sqlite3 /var/lib/app/production.db \"PRAGMA wal_checkpoint(TRUNCATE); PRAGMA busy_timeout = 5000;\"",
      "verify": "ls -lh /var/lib/app/production.db-wal",
      "rollback": "sqlite3 /var/lib/app/production.db \"PRAGMA wal_checkpoint(PASSIVE);\""
    },
    {
      "id": "dt-a5",
      "section": "Stack Runbooks",
      "os": [
        "linux"
      ],
      "ifTitle": "PostgreSQL RLS — IF: Silent 0 Rows Returned or Cross-Tenant Violation",
      "triage": "psql -c \"SHOW app.current_tenant_id;\"\npsql -c \"SELECT polname, polcmd, polroles, polqual, polwithcheck FROM pg_policy WHERE polrelid = 'target_table'::regclass;\"",
      "blast": "Modifying RLS policies directly controls row visibility across all tenants.",
      "fix": "psql -c \"ALTER POLICY tenant_isolation_policy ON target_table USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);\"",
      "verify": "psql -c \"SET LOCAL app.current_tenant_id = '<test_uuid>'; SELECT count(*) FROM target_table;\"",
      "rollback": "psql -c \"ALTER POLICY tenant_isolation_policy ON target_table USING (tenant_id = current_setting('app.current_tenant_id')::uuid);\""
    },
    {
      "id": "dt-a6",
      "section": "Stack Runbooks",
      "os": [
        "linux"
      ],
      "ifTitle": "PostgreSQL Async — IF: asyncpg PoolTimeout / Pool Exhaustion",
      "triage": "psql -c \"SELECT application_name, state, count(*) FROM pg_stat_activity GROUP BY application_name, state;\"\npsql -c \"SELECT count(*) FROM pg_stat_activity WHERE wait_event_type = 'Client';\"",
      "blast": "Lowering pool sizes limits total concurrency per container.",
      "fix": "psql -c \"SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE state = 'idle in transaction' AND query_start < now() - interval '2 minutes';\"\nsed -i 's/DB_POOL_MAX_SIZE=.*/DB_POOL_MAX_SIZE=10/' /etc/fastapi-app/prod.env && systemctl restart fastapi-app",
      "verify": "psql -c \"SELECT count(*) FROM pg_stat_activity WHERE application_name = 'fastapi-app';\"",
      "rollback": "sed -i 's/DB_POOL_MAX_SIZE=.*/DB_POOL_MAX_SIZE=20/' /etc/fastapi-app/prod.env && systemctl restart fastapi-app"
    },
    {
      "id": "dt-a7",
      "section": "Stack Runbooks",
      "os": [
        "linux"
      ],
      "ifTitle": "Cloudflare — IF: Error 521 (Down) / 522 (Timeout) / 524 (Read Timeout)",
      "triage": "curl -Iv --resolve example.com:443:<ORIGIN_IP> https://example.com/health\nss -tulpn | grep -E \":80|:443\"",
      "blast": "Modifying firewall or reloading Nginx alters ingress traffic.",
      "fix": "systemctl start nginx\nsed -i 's/proxy_read_timeout .*/proxy_read_timeout 100s;/' /etc/nginx/conf.d/default.conf && nginx -s reload",
      "verify": "curl -I -s https://example.com/health | grep \"HTTP/\"",
      "rollback": "sed -i 's/proxy_read_timeout .*/proxy_read_timeout 60s;/' /etc/nginx/conf.d/default.conf && nginx -s reload"
    },
    {
      "id": "dt-a8",
      "section": "Stack Runbooks",
      "os": [
        "linux"
      ],
      "ifTitle": "Cloudflare — IF: 525/526 SSL Handshake Failed or Redirect Loop",
      "triage": "openssl s_client -connect <ORIGIN_IP>:443 -servername example.com -showcerts < /dev/null | openssl x509 -noout -dates -issuer\ncurl -I http://<ORIGIN_IP> -H \"Host: example.com\"",
      "blast": "Installing new certificates reloads edge web ingress.",
      "fix": "# Align Cloudflare SSL mode to Full (Strict) and deploy Origin CA or Let's Encrypt:\ncertbot --nginx -d example.com --keep-until-expiring\nnginx -t && nginx -s reload",
      "verify": "curl -Iv https://example.com 2>&1 | grep -E \"SSL certificate verify ok|HTTP/2 200\"",
      "rollback": "cp /etc/nginx/conf.d/ssl.conf.bak /etc/nginx/conf.d/ssl.conf && nginx -s reload"
    },
    {
      "id": "dt-a9",
      "section": "Stack Runbooks",
      "os": [
        "linux"
      ],
      "ifTitle": "Nginx — IF: 111 Refused / 413 Too Large / SSE & WebSocket Buffering",
      "triage": "grep -E \"111: Connection refused|client intended to send too large body\" /var/log/nginx/error.log | tail -n 20",
      "blast": "Disabling proxy buffering increases memory during slow chunked transfers.",
      "fix": "cat << 'EOF' > /etc/nginx/conf.d/streaming.conf\nclient_max_body_size 50M;\nproxy_http_version 1.1;\nproxy_set_header Upgrade $http_upgrade;\nproxy_set_header Connection \"upgrade\";\nproxy_buffering off;\nproxy_cache off;\nEOF\nnginx -t && nginx -s reload",
      "verify": "curl -i -N -H \"Accept: text/event-stream\" http://127.0.0.1/events",
      "rollback": "rm /etc/nginx/conf.d/streaming.conf && nginx -s reload"
    },
    {
      "id": "dt-a10",
      "section": "Stack Runbooks",
      "os": [
        "linux"
      ],
      "ifTitle": "systemd — IF: 203/EXEC, 217/USER, or ProtectSystem=strict Read-Only Block",
      "triage": "systemctl status <service_name> --no-pager -l\nsystemctl show <service_name> -p ProtectSystem -p ReadWritePaths -p ExecStart -p User",
      "blast": "Sandboxing adjustments change write paths and require daemon-reload.",
      "fix": "systemctl edit <service_name> --stdin << 'EOF'\n[Service]\nReadWritePaths=/var/lib/app /var/log/app\nEOF\nsystemctl daemon-reload && systemctl restart <service_name>",
      "verify": "systemctl is-active <service_name>",
      "rollback": "rm /etc/systemd/system/<service_name>.service.d/override.conf && systemctl daemon-reload && systemctl restart <service_name>"
    },
    {
      "id": "dt-a11",
      "section": "Stack Runbooks",
      "os": [
        "linux"
      ],
      "ifTitle": "Ollama — IF: Unreachable on LAN (Bound Only to 127.0.0.1:11434)",
      "triage": "ss -tulpn | grep 11434\nsystemctl show ollama.service -p Environment",
      "blast": "Binding to 0.0.0.0 exposes Ollama on LAN without built-in auth.",
      "fix": "systemctl edit ollama.service --stdin << 'EOF'\n[Service]\nEnvironment=\"OLLAMA_HOST=0.0.0.0:11434\"\nEOF\nsystemctl daemon-reload && systemctl restart ollama",
      "verify": "curl -s http://127.0.0.1:11434/api/version",
      "rollback": "rm /etc/systemd/system/ollama.service.d/override.conf && systemctl daemon-reload && systemctl restart ollama"
    },
    {
      "id": "dt-a12",
      "section": "Stack Runbooks",
      "os": [
        "linux"
      ],
      "ifTitle": "Ollama — IF: Model Load OOM / CPU Thrashing on 8 GiB RAM Hardware",
      "triage": "free -h && vmstat 1 3\nollama ps\ndmesg -T | grep -i -E \"ollama|oom-killer\" | tail -n 10",
      "blast": "Evicting models from RAM terminates active generation streams.",
      "fix": "ollama stop $(ollama ps | awk 'NR>1 {print $1}')\nsystemctl edit ollama.service --stdin << 'EOF'\n[Service]\nEnvironment=\"OLLAMA_NUM_PARALLEL=1\"\nEnvironment=\"OLLAMA_MAX_LOADED_MODELS=1\"\nEOF\nsystemctl daemon-reload && systemctl restart ollama",
      "verify": "curl -s http://localhost:11434/api/generate -d '{\"model\": \"llama3.2:1b\", \"prompt\": \"ping\", \"options\": {\"num_ctx\": 2048}, \"stream\": false}' | jq .done",
      "rollback": "ollama stop $(ollama ps | awk 'NR>1 {print $1}') && systemctl restart ollama"
    }
  ],
  "symptomDecoders": [
    {
      "id": "sd-1",
      "tier": "1st -> 2nd Line",
      "domain": "Identity, Auth & Permissions (IAM / Entra ID / AD)",
      "rows": [
        {
          "cause": "Expired/revoked SSO token or MFA loop",
          "ticket": "\"The app is down / blank page / 403 error\"",
          "tell": "Works in Incognito/Private window or for another user"
        },
        {
          "cause": "Cached old password on mobile/service",
          "ticket": "\"Account locks out every 15–30 minutes\"",
          "tell": "Locks out when user is away from keyboard"
        },
        {
          "cause": "Stale group/RBAC role membership",
          "ticket": "\"Feature missing / app uninstalled itself\"",
          "tell": "App opens normally; only specific menu/action fails"
        },
        {
          "cause": "Conditional Access / device compliance block",
          "ticket": "\"Can't sign in off-network / from home\"",
          "tell": "Password is accepted; sign-in fails on policy/device check"
        }
      ],
      "questions": [
        "Did this work earlier today, or right after a password change or role move?",
        "Does it happen in a private/incognito browser window or on another device?",
        "Are you on office Wi-Fi, home Wi-Fi, or VPN right now?"
      ],
      "cli": [
        {
          "os": "windows",
          "cmd": "klist",
          "desc": "List cached Kerberos tickets and check expiry."
        },
        {
          "os": "windows",
          "cmd": "dsregcmd /status",
          "desc": "Check Azure AD / Entra ID device join, SSO, and PRT state."
        },
        {
          "os": "windows",
          "cmd": "whoami /groups",
          "desc": "Show current security group memberships in active session."
        },
        {
          "os": "linux",
          "cmd": "klist",
          "desc": "Inspect active Kerberos ticket cache (AD/IPA)."
        },
        {
          "os": "linux",
          "cmd": "id",
          "desc": "Verify current UID, GID, and supplementary groups."
        },
        {
          "os": "linux",
          "cmd": "journalctl -u sssd --since \"30 minutes ago\" --no-pager",
          "desc": "Check SSSD authentication and domain cache logs."
        }
      ],
      "escalate": [
        "Sign-in logs show Conditional Access, CA/mTLS certificate, or federation (SAML/OIDC) policy failure beyond a password reset or token refresh.",
        "Account lockouts trace to a service account, scheduled task, or DC replication / AD group sync issue.",
        "Multiple users lose access to the same core identity or SaaS app simultaneously."
      ]
    },
    {
      "id": "sd-2",
      "tier": "1st -> 2nd Line",
      "domain": "Network, DNS & Connectivity",
      "rows": [
        {
          "cause": "DNS cache poisoning / broken internal DNS",
          "ticket": "\"Internet is down / portal can't be found\"",
          "tell": "IP ping works; hostname lookup fails or returns wrong IP"
        },
        {
          "cause": "Split-tunnel VPN / overlapping subnet",
          "ticket": "\"VPN connected, but internal shares/apps time out\"",
          "tell": "VPN says connected; local and remote subnets overlap"
        },
        {
          "cause": "DHCP failure / APIPA (169.254.x.x)",
          "ticket": "\"Ethernet / docking station port is dead\"",
          "tell": "Link light active; host gets 169.254.x.x or no gateway"
        },
        {
          "cause": "Firewall / port block (UDP media or DB port)",
          "ticket": "\"Call drops / app hangs mid-save\"",
          "tell": "TCP port 443 connects, but specific app/media ports fail"
        }
      ],
      "questions": [
        "Can you reach any external site like 8.8.8.8 or a public website, or is nothing loading at all?",
        "Are you connected via Ethernet, Wi-Fi, or VPN, and did you switch networks recently?",
        "Do teammates on the same office Wi-Fi or VPN have the same issue?"
      ],
      "cli": [
        {
          "os": "windows",
          "cmd": "ipconfig /all",
          "desc": "Inspect IP, subnet mask, default gateway, DNS, and DHCP lease."
        },
        {
          "os": "windows",
          "cmd": "nslookup internal.service.local",
          "desc": "Query name resolution directly against configured DNS."
        },
        {
          "os": "windows",
          "cmd": "Test-NetConnection -ComputerName 10.10.10.5 -Port 443",
          "desc": "Test TCP reachability and port open state."
        },
        {
          "os": "linux",
          "cmd": "ip addr && ip route",
          "desc": "Check interface IPs, routing table, and default gateway."
        },
        {
          "os": "linux",
          "cmd": "resolvectl status",
          "desc": "Inspect systemd-resolved DNS servers and search domains."
        },
        {
          "os": "linux",
          "cmd": "nc -zv -w 3 10.10.10.5 443",
          "desc": "Test TCP port reachability with 3s timeout."
        }
      ],
      "escalate": [
        "Routing tables show overlapping subnets, missing VPN routes, or asymmetric routing across sites.",
        "Internal DNS servers fail for multiple hosts or DHCP scopes are exhausted.",
        "Packet drops or port blocks require firewall rule changes, NAT inspection, or switch/VLAN reconfiguration."
      ]
    },
    {
      "id": "sd-3",
      "tier": "1st -> 2nd Line",
      "domain": "Endpoint OS, Hardware & Peripherals",
      "rows": [
        {
          "cause": "Fast Startup / long uptime memory or driver leak",
          "ticket": "\"Laptop is sluggish / USB or Bluetooth drops\"",
          "tell": "High uptime (>7 days) even though user says they shut down"
        },
        {
          "cause": "Full system drive (0–5% free space)",
          "ticket": "\"Apps crash / updates fail / file save errors\"",
          "tell": "Multiple unrelated apps fail or throw write/temp errors"
        },
        {
          "cause": "USB-C dock PD / firmware hang",
          "ticket": "\"External monitors / dock peripherals died\"",
          "tell": "Built-in screen works; power-draining dock fixes displays"
        },
        {
          "cause": "Corrupted user profile vs. OS fault",
          "ticket": "\"Start menu / desktop / apps broken\"",
          "tell": "Fresh or second user profile on same box works normally"
        }
      ],
      "questions": [
        "When did you last do a full restart rather than shutting down or closing the lid?",
        "Are external screens, mice, or audio running through a dock or hub?",
        "Did this start right after an OS update, driver install, or physical drop/spill?"
      ],
      "cli": [
        {
          "os": "windows",
          "cmd": "systeminfo | findstr /i \"Boot Time\"",
          "desc": "Verify real last boot vs Fast Startup."
        },
        {
          "os": "windows",
          "cmd": "Get-PSDrive -PSProvider FileSystem | Select-Object Name,Free,Used",
          "desc": "Check free disk space on drives."
        },
        {
          "os": "windows",
          "cmd": "pnputil /enum-devices /problem",
          "desc": "List devices reporting driver error codes."
        },
        {
          "os": "linux",
          "cmd": "uptime -s",
          "desc": "Show exact system boot timestamp and uptime."
        },
        {
          "os": "linux",
          "cmd": "df -h",
          "desc": "Check available disk space across mounted filesystems."
        },
        {
          "os": "linux",
          "cmd": "dmesg -T --level=err,warn | tail -n 30",
          "desc": "View recent kernel, USB, and hardware warnings."
        }
      ],
      "escalate": [
        "Hardware diagnostics, SMART checks, or dmesg/pnputil indicate failing SSD/RAM/battery or motherboard fault.",
        "OS image corruption resists sfc /scannow / DISM or package repair and requires re-imaging.",
        "Dock or endpoint firmware/BIOS updates require staged rollout or warranty/RMA replacement."
      ]
    },
    {
      "id": "sd-4",
      "tier": "1st -> 2nd Line",
      "domain": "Applications, Browsers & SaaS",
      "rows": [
        {
          "cause": "Corrupted browser profile / extension / cache",
          "ticket": "\"Web app broken after overnight release\"",
          "tell": "Works cleanly in guest/incognito profile or another browser"
        },
        {
          "cause": "File lock (~$...) or cloud sync conflict",
          "ticket": "\"Changes overwritten / file stuck read-only\"",
          "tell": "Lock file present or sync client shows conflict/pause state"
        },
        {
          "cause": "API rate limit (429) or expired token/cert",
          "ticket": "\"Integration stopped / app spins endlessly\"",
          "tell": "DevTools or logs show 401, 403, 429, or 5xx responses"
        },
        {
          "cause": "Missing runtime / broken PATH / config",
          "ticket": "\"Clicked app icon and nothing happened\"",
          "tell": "Process starts and exits immediately or throws missing-dependency error"
        }
      ],
      "questions": [
        "Does the web app or portal load in a private/incognito window or different browser?",
        "Is the file open on another machine or stored in a shared/synced folder?",
        "Do you see a specific HTTP code, error pop-up, or blank screen?"
      ],
      "cli": [
        {
          "os": "windows",
          "cmd": "Get-Process | Sort-Object WorkingSet64 -Descending | Select-Object -First 10 Name,Id,WorkingSet64",
          "desc": "Spot hung or memory-hogging processes."
        },
        {
          "os": "windows",
          "cmd": "Get-WinEvent -LogName Application -MaxEvents 20 | Where-Object {$_.LevelDisplayName -in @('Error','Warning')}",
          "desc": "Inspect recent application errors/warnings."
        },
        {
          "os": "windows",
          "cmd": "where.exe python",
          "desc": "Verify executable resolution and PATH ordering."
        },
        {
          "os": "linux",
          "cmd": "ps aux --sort=-%mem | head -n 11",
          "desc": "List top memory-consuming processes."
        },
        {
          "os": "linux",
          "cmd": "journalctl -u myapp.service --since \"1 hour ago\" --no-pager",
          "desc": "Check service logs for errors or restarts."
        },
        {
          "os": "linux",
          "cmd": "which myapp && echo \"$PATH\"",
          "desc": "Confirm binary location and active PATH entries."
        }
      ],
      "escalate": [
        "SaaS or internal app returns persistent 5xx errors, webhook/API failures, or backend DB/sync corruption affecting multiple users.",
        "Custom internal scripts, dependencies, or configs need code/config changes beyond cache resets.",
        "Application crashes reproduce across clean profiles and multiple machines."
      ]
    },
    {
      "id": "sd-5",
      "tier": "1st -> 2nd Line",
      "domain": "Cloud, Email & Collaboration",
      "rows": [
        {
          "cause": "SPF/DKIM/DMARC failure or quarantine rule",
          "ticket": "\"External clients aren't getting our emails\"",
          "tell": "Internal mail works; external lacks bounce or hits spam/quarantine"
        },
        {
          "cause": "Expired TLS/SSL certificate or chain",
          "ticket": "\"Security warning / mobile sync failing\"",
          "tell": "Cert validity date is past or intermediate chain missing"
        },
        {
          "cause": "Mailbox or cloud storage quota full",
          "ticket": "\"Can't send mail / sync stopped\"",
          "tell": "Web login works, but writes/syncs fail due to quota limit"
        },
        {
          "cause": "Calendar/shared mailbox delegation drift",
          "ticket": "\"Shared inbox/calendar missing or read-only\"",
          "tell": "Owner has access; delegate permissions or auto-mapping failed"
        }
      ],
      "questions": [
        "Does email fail only to external domains, or internally as well?",
        "Did you get a bounce-back message (NDR) with an error code or SMTP reason?",
        "Does webmail/web storage work when the desktop client fails?"
      ],
      "cli": [
        {
          "os": "windows",
          "cmd": "nslookup -type=TXT example.com",
          "desc": "Check SPF or verification TXT records."
        },
        {
          "os": "windows",
          "cmd": "[System.Net.ServicePointManager]::SecurityProtocol",
          "desc": "Inspect TLS protocol settings in PowerShell."
        },
        {
          "os": "windows",
          "cmd": "Test-NetConnection -ComputerName smtp.example.com -Port 587",
          "desc": "Check reachability to SMTP submission port 587."
        },
        {
          "os": "linux",
          "cmd": "dig +short TXT example.com",
          "desc": "Query DNS TXT records (SPF/DMARC)."
        },
        {
          "os": "linux",
          "cmd": "echo | openssl s_client -connect example.com:443 -servername example.com 2>/dev/null | openssl x509 -noout -dates -subject -issuer",
          "desc": "Inspect TLS certificate dates and issuer chain."
        },
        {
          "os": "linux",
          "cmd": "curl -I -m 5 https://example.com",
          "desc": "Check HTTP/TLS headers with 5s timeout."
        }
      ],
      "escalate": [
        "DNS mail records (SPF, DKIM, DMARC), mail transport rules, or TLS certificates need updating/renewing.",
        "Tenant-wide mail flow, spam/quarantine policy, or cloud storage quota adjustments require admin/infra changes.",
        "Shared mailbox, group, or drive permissions require audit or cross-system sync repair."
      ]
    },
    {
      "id": "sd-6",
      "tier": "1st -> 2nd Line",
      "domain": "Security & False-Positive Triage",
      "rows": [
        {
          "cause": "EDR/AV quarantine of legitimate tool/script",
          "ticket": "\"Script/tool vanished or says Access Denied\"",
          "tell": "Worked previously; security log shows recent quarantine/block"
        },
        {
          "cause": "Session token theft / impossible travel",
          "ticket": "\"Random sign-out / unexpected MFA prompts\"",
          "tell": "Valid session active from unusual location/IP right after login"
        },
        {
          "cause": "Phishing link / malicious attachment click",
          "ticket": "\"Clicked strange link / browser redirected\"",
          "tell": "User opened suspicious URL/file or entered creds on lookalike page"
        },
        {
          "cause": "Rogue scheduled task / persistence entry",
          "ticket": "\"Unknown pop-up or background process\"",
          "tell": "Unfamiliar task/service starts on boot or at fixed intervals"
        }
      ],
      "questions": [
        "Did you click a link, download a file, or approve an MFA prompt you didn't expect?",
        "What exact file name, URL, or time did the warning or strange activity happen?",
        "Has your workstation been left unattended or shared with anyone else?"
      ],
      "cli": [
        {
          "os": "windows",
          "cmd": "Get-MpThreatDetection",
          "desc": "View Windows Defender detections and quarantine actions."
        },
        {
          "os": "windows",
          "cmd": "schtasks /query /fo LIST /v",
          "desc": "List scheduled tasks, commands, and triggers."
        },
        {
          "os": "windows",
          "cmd": "netstat -ano",
          "desc": "Inspect active TCP/UDP connections and owning PIDs."
        },
        {
          "os": "linux",
          "cmd": "last -n 20",
          "desc": "Show recent user login sessions, source IPs, and timestamps."
        },
        {
          "os": "linux",
          "cmd": "ss -tulnp",
          "desc": "List listening sockets and owning processes/PIDs."
        },
        {
          "os": "linux",
          "cmd": "crontab -l && ls -la /etc/cron*",
          "desc": "Check user crontab and system cron directories."
        }
      ],
      "escalate": [
        "Endpoint shows signs of active compromise, credential harvesting, unauthorized remote access, or malware (isolate host & escalate immediately).",
        "Legitimate software or business script needs a scoped security exclusion after risk review.",
        "Audit logs require correlation across identity, firewall, endpoint, or cloud telemetry."
      ]
    },
    {
      "id": "sd-7",
      "tier": "2nd Line Deep-Dive",
      "domain": "Linux Host, Storage & systemd Services",
      "rows": [
        {
          "cause": "Inode exhaustion (100% IUse%) with free GB left",
          "ticket": "\"App fails to write logs/sessions: No space left on device\"",
          "tell": "df -h shows free GB, but df -i is at 100% (millions of tiny files)."
        },
        {
          "cause": "Deleted open file holding disk space ((deleted) fd)",
          "ticket": "\"Disk is full, yet du -sh /* doesn't add up\"",
          "tell": "Running daemon holds open FD to unlinked large log file."
        },
        {
          "cause": "Filesystem remounted read-only (ro) after I/O error",
          "ticket": "\"DB/service crashed and won't restart; files won't save\"",
          "tell": "mount shows (ro,...); dmesg logs EXT4-fs error or blk_update_request."
        },
        {
          "cause": "OOM Killer terminating worker process",
          "ticket": "\"API/service randomly drops every few hours with no app error\"",
          "tell": "Service restarts cleanly; dmesg -T shows Out of memory: Killed process."
        },
        {
          "cause": "Wrong EnvironmentFile / WorkingDirectory / User in systemd",
          "ticket": "\"Script works manually, fails in systemd\"",
          "tell": "Manual shell has user PATH and .env; systemd runs stripped env."
        }
      ],
      "questions": [],
      "cli": [
        {
          "os": "linux",
          "cmd": "df -h && df -i",
          "desc": "Compare block space against inode exhaustion."
        },
        {
          "os": "linux",
          "cmd": "sudo lsof +L1",
          "desc": "Find deleted files still held open by running processes."
        },
        {
          "os": "linux",
          "cmd": "findmnt -no OPTIONS / && dmesg -T | grep -iE \"oom|kill|ext4|xfs|i/o error\" | tail -n 25",
          "desc": "Check RO mounts and kernel OOM/disk faults."
        },
        {
          "os": "linux",
          "cmd": "systemctl status <service> --no-pager && journalctl -u <service> -n 40 --no-pager",
          "desc": "Inspect unit exit code (203/EXEC, 1/FAILURE) and logs."
        }
      ],
      "escalate": [
        "Underlying block device reports hardware/NVMe/cloud volume I/O errors requiring volume replacement or fsck maintenance window.",
        "Memory leak inside application code causes repeated OOM kills even after host RAM verification."
      ]
    },
    {
      "id": "sd-8",
      "tier": "2nd Line Deep-Dive",
      "domain": "Bash Scripting, Permissions & Cron Automation",
      "rows": [
        {
          "cause": "CRLF (\\r\\n) Windows line endings in script",
          "ticket": "\"/bin/bash^M: bad interpreter: No such file or directory\"",
          "tell": "File exists and has +x, yet kernel cannot locate interpreter path."
        },
        {
          "cause": "Missing +x on parent directory (drwxr-x---)",
          "ticket": "\"User has rwx on file, still gets Permission denied\"",
          "tell": "File permissions look fine, but parent directory lacks execute (x) bit."
        },
        {
          "cause": "Cron minimal PATH (/usr/bin:/bin)",
          "ticket": "\"Backup/sync script stopped in cron, works in SSH\"",
          "tell": "Cron fails silently on /usr/local/bin or ~/.local/bin without full paths."
        },
        {
          "cause": "Unquoted variables / globbing breaking on spaces",
          "ticket": "\"Batch script fails only on certain customer/file names\"",
          "tell": "Works on test.csv, breaks on filenames with spaces (Report Final.csv)."
        },
        {
          "cause": "Subshell variable scope loss (cmd | while read)",
          "ticket": "\"Script exits 0, but summary/output is empty\"",
          "tell": "Pipe runs while-loop in a subshell; variables updated inside are discarded."
        }
      ],
      "questions": [],
      "cli": [
        {
          "os": "linux",
          "cmd": "file script.sh && head -n 1 script.sh | cat -A",
          "desc": "Detect CRLF (^M$) endings and shebang issues."
        },
        {
          "os": "linux",
          "cmd": "namei -l /full/path/to/target/file",
          "desc": "Audit permissions on EVERY directory from / down to the file."
        },
        {
          "os": "linux",
          "cmd": "journalctl -u cron --since \"2 hours ago\" --no-pager",
          "desc": "Check cron execution logs and exit statuses."
        },
        {
          "os": "linux",
          "cmd": "bash -x ./script.sh",
          "desc": "Trace command expansion and variable values step by step."
        }
      ],
      "escalate": [
        "Production automation requires refactoring shared pipeline scripts, secret injection, or sudoers/ACL policy changes.",
        "SELinux or AppArmor mandatory access control denials (avc: denied) block a legitimate service path."
      ]
    },
    {
      "id": "sd-9",
      "tier": "2nd Line Deep-Dive",
      "domain": "Linux Networking, DNS & Firewalls",
      "rows": [
        {
          "cause": "Service bound to 127.0.0.1 instead of 0.0.0.0",
          "ticket": "\"Service is active, remote clients get Connection refused\"",
          "tell": "curl localhost:8080 succeeds locally; external requests fail immediately."
        },
        {
          "cause": "PMTUD blackhole / VPN MTU mismatch",
          "ticket": "\"SSH & ping work, large transfers or HTTPS hang\"",
          "tell": "Small packets pass; TCP stalls right after TLS handshake or scp start."
        },
        {
          "cause": "Host firewall (ufw/nftables/iptables) dropping input/forward",
          "ticket": "\"Port listening in ss, external health check times out\"",
          "tell": "ss -tulnp confirms 0.0.0.0, but SYN packets dropped silently."
        },
        {
          "cause": "Stale systemd-resolved / /etc/resolv.conf nameserver",
          "ticket": "\"Server cannot pull packages or reach external APIs\"",
          "tell": "curl -I https://1.1.1.1 works; domain lookups time out or SERVFAIL."
        },
        {
          "cause": "Ephemeral port exhaustion or TIME_WAIT flood",
          "ticket": "\"High-traffic proxy intermittently fails upstream\"",
          "tell": "Errors spike only under load; ss -s shows tens of thousands in TIME-WAIT."
        }
      ],
      "questions": [],
      "cli": [
        {
          "os": "linux",
          "cmd": "ss -tulnp",
          "desc": "Verify bind address (127.0.0.1 vs 0.0.0.0 vs ::) and owning PID."
        },
        {
          "os": "linux",
          "cmd": "sudo ufw status verbose || sudo nft list ruleset",
          "desc": "Check active host firewall drop/reject rules."
        },
        {
          "os": "linux",
          "cmd": "resolvectl query api.example.com && dig @8.8.8.8 api.example.com +short",
          "desc": "Compare local stub resolver against upstream DNS."
        },
        {
          "os": "linux",
          "cmd": "ping -M do -s 1472 -c 3 8.8.8.8",
          "desc": "Test Path MTU (1472 + 28 header = 1500 bytes)."
        }
      ],
      "escalate": [
        "Packet capture (tcpdump) shows SYN leaving host with no return SYN-ACK from upstream gateway/LB.",
        "BGP/OSPF routing, VXLAN overlay, or host kernel sysctl network tuning is required."
      ]
    },
    {
      "id": "sd-10",
      "tier": "2nd Line Deep-Dive",
      "domain": "Cloud Infrastructure (AWS / Azure / GCP / Containers)",
      "rows": [
        {
          "cause": "Security Group vs. NACL stateless return-port block",
          "ticket": "\"Inbound 443 allowed in SG, traffic still times out\"",
          "tell": "Stateful SG allows 443, stateless NACL blocks outbound ephemeral ports (1024–65535)."
        },
        {
          "cause": "Expired IAM Instance Profile / Workload Identity / SP",
          "ticket": "\"App worked yesterday; now 403 AccessDenied on S3/Blob/Secrets\"",
          "tell": "No code deployed; credentials expired or trust policy drifted."
        },
        {
          "cause": "NAT Gateway / Private Subnet missing 0.0.0.0/0 route",
          "ticket": "\"Cloud VM cannot run apt update or reach external webhooks\"",
          "tell": "Private-to-private VPC works; all outbound internet hangs."
        },
        {
          "cause": "Target Group health check path/port mismatch",
          "ticket": "\"LB returns 502/503 while VM is healthy\"",
          "tell": "App runs on 8000, ALB probes / on 80 or gets 301/401 instead of 200."
        },
        {
          "cause": "Container CrashLoopBackOff (bad liveness probe / missing secret)",
          "ticket": "\"Container keeps restarting every 30 seconds\"",
          "tell": "Starts briefly then killed by orchestrator probe or exits 1/137."
        }
      ],
      "questions": [],
      "cli": [
        {
          "os": "linux",
          "cmd": "curl -s -m 3 -H \"Metadata-Flavor: Google\" http://169.254.169.254/computeMetadata/v1/instance/service-accounts/default/email",
          "desc": "GCP: confirm attached service account from inside VM."
        },
        {
          "os": "linux",
          "cmd": "TOKEN=$(curl -s -X PUT \"http://169.254.169.254/latest/api/token\" -H \"X-aws-ec2-metadata-token-ttl-seconds: 60\") && curl -s -H \"X-aws-ec2-metadata-token: $TOKEN\" http://169.254.169.254/latest/meta-data/iam/security-credentials/",
          "desc": "AWS IMDSv2: confirm attached IAM role."
        },
        {
          "os": "linux",
          "cmd": "curl -i -m 5 http://localhost:8000/health",
          "desc": "Verify exact HTTP status returned to load balancer probes."
        },
        {
          "os": "linux",
          "cmd": "docker ps -a && docker logs --tail 50 <container>",
          "desc": "Inspect container exit codes (137=OOM, 1=app) and crash output."
        }
      ],
      "escalate": [
        "Fix requires modifying Terraform/IaC state, VPC route tables, NACLs, IAM trust policies, or LB listener rules.",
        "Cloud provider regional degradation or quota/vCPU/IP exhaustion blocks auto-scaling."
      ]
    }
  ],
  "escalationGuide": {
    "fastTrack": [
      {
        "title": "Major / Multi-User Incident (3+ users or core service down)",
        "detail": "Attach ticket ID, observed failure, one shared/host check, and route immediately — do not run 10 individual user checks first."
      },
      {
        "title": "Active Security / Compromise Signal",
        "detail": "Isolate endpoint or revoke session per playbook immediately, log timestamp and observed indicator, and escalate to Security/2nd line without delay."
      },
      {
        "title": "Hard Time-Box Hit (5+ minutes on isolated check)",
        "detail": "Paste exact outputs gathered so far (Proof 1–3) with Status: Time-boxed rather than guessing blindly."
      }
    ],
    "rules1stLine": [
      "No naked handoffs: Never escalate with only \"User says X is broken\" or \"Tried rebooting, still broken.\"",
      "Include raw evidence: Paste exact command output, status codes, or timestamps — not \"checked network and it looked fine.\"",
      "State what is ruled out: Name at least one false lead already checked so 2nd line does not repeat basic triage."
    ],
    "rules2ndLine": [
      "No unactioned rejections: Cannot bounce back with \"Not 2nd line\", \"Works for me\", or \"Ask user to try again.\"",
      "Mandatory Return Payload: (1) Why returned (missing/contradictory proof), (2) Exact next check/command with expected pass/fail values, (3) Next owner if that check fails.",
      "One-Bounce Cap: A ticket may bounce back to 1st line at most ONCE on the same hypothesis; if still unresolved, 2nd line owns the next diagnostic step or routes to the right team."
    ],
    "auditChecks": [
      "Did I state the symptom in the user's words plus any exact error code?",
      "Do I have 3 concrete pieces of evidence (reproduction/state + 2 isolated checks with real output)?",
      "If a 2nd-line engineer reads this cold, can they see what was ruled out in 15 seconds?"
    ]
  }
};
