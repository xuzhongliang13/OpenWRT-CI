#!/bin/bash
# 自定义：为 SBE1V1K(IPQ95XX) 启用板载 EFR32MG21 蓝牙（CPC -> 虚拟 hci0 -> BlueZ）
# 由 Scripts/Packages.sh 在 make defconfig 之前 source 执行，工作目录为 ./wrt/

if [[ "${WRT_CONFIG}" != "IPQ95XX" ]]; then
	# 由 Scripts/Packages.sh source 执行，用 return 而不是 exit，避免中断调用方
	return 0 2>/dev/null || exit 0
fi

echo "== [BT] Applying EFR32MG21 CPC Bluetooth customization for IPQ95XX =="

# ---- 1) 打开内核蓝牙选项（内建 /dev/vhci，无需单独 kmod 包）----
# OpenWrt 的 kmod-bluetooth 通过 KCONFIG 设置 CONFIG_BT，但 CONFIG_BT_HCIVHCI
# 没有任何包声明，故直接在 generic 内核配置里打开。
# 找到当前内核版本对应的 generic config（如 config-6.18）
# 注意目录里还有 config-filter，必须只匹配带版本号的文件
KCFG=$(find ./target/linux/generic/ -maxdepth 1 -type f -name 'config-[0-9]*' 2>/dev/null | sort -V | tail -1)
[ -n "$KCFG" ] || KCFG="./target/linux/generic/config-6.18"
if [ -f "$KCFG" ]; then
	for OPT in CONFIG_BT CONFIG_BT_BREDR CONFIG_BT_LE CONFIG_BT_HCIVHCI CONFIG_BT_RFCOMM CONFIG_BT_BNEP CONFIG_BT_HIDP \
	           CONFIG_CGROUPS CONFIG_CGROUP_DEVICE CONFIG_CGROUP_SCHED CONFIG_CGROUP_FREEZER CONFIG_CGROUP_PIDS \
	           CONFIG_MEMCG CONFIG_BLK_CGROUP CONFIG_NAMESPACES CONFIG_UTS_NS CONFIG_IPC_NS CONFIG_PID_NS \
	           CONFIG_NET_NS CONFIG_USER_NS CONFIG_VETH CONFIG_BRIDGE CONFIG_BRIDGE_NETFILTER \
	           CONFIG_OVERLAY_FS CONFIG_EXT4_FS CONFIG_F2FS_FS CONFIG_NETFILTER_XT_MATCH_ADDRTYPE \
	           CONFIG_NETFILTER_XT_MATCH_CONNTRACK CONFIG_NF_NAT; do
		sed -i "s/^# ${OPT} is not set/${OPT}=y/" "$KCFG"
		grep -q "^${OPT}=y" "$KCFG" || echo "${OPT}=y" >> "$KCFG"
	done
	echo "[BT] kernel config ${KCFG} patched (BT + Docker cgroups/namespaces/veth built-in)"
else
	echo "[BT] WARNING: ${KCFG} not found, skip kernel config patch"
fi

# kmod-bluetooth 会被 bluez-daemon 自动拉入，其 KCONFIG 默认把 CONFIG_BT
# 设为模块（=m），会导致内建的 hci_vhci 被内核降级、/dev/vhci 消失。
# 这里只精确改写 KernelPackage/bluetooth 这一个定义块：KCONFIG 固定为内建、
# FILES 清空（内建时不生成 .ko）、删除 AUTOLOAD（内建无需 modprobe）。
# 注意：绝对不要用全局字符串替换处理 FILES:= \，本文件里共有 6 处，
# 全部替换会让后续 tab 缩进的 .ko 行变成孤立的 recipe 行，导致整个
# package/kernel/linux 的 Makefile 解析失败、所有 kmod 包消失。
BTMK="./package/kernel/linux/modules/bluetooth.mk"
if [ -f "$BTMK" ]; then
	python3 - "$BTMK" <<'PYEOF'
import re, sys
p = sys.argv[1]
s = open(p, encoding='utf-8').read()
m = re.search(r'(?ms)^define KernelPackage/bluetooth\n.*?^endef\n', s)
if not m:
    print('[BT] WARN: KernelPackage/bluetooth block not found')
else:
    b = m.group(0)
    kc = ("  KCONFIG:= \\\n"
          "\tCONFIG_BT=y \\\n"
          "\tCONFIG_BT_BREDR=y \\\n"
          "\tCONFIG_BT_DEBUGFS=n \\\n"
          "\tCONFIG_BT_LE=y \\\n"
          "\tCONFIG_BT_RFCOMM=y \\\n"
          "\tCONFIG_BT_BNEP=y \\\n"
          "\tCONFIG_BT_HIDP=y\n")
    b = re.sub(r'(?ms)^  KCONFIG:= \\\n.*?(?=^  \$\(call AddDepends/rfkill\))',
               kc, b, count=1)
    b = re.sub(r'(?m)^  FILES:= \\\n(?:^\t\$\(LINUX_DIR\)/net/bluetooth/[^\n]*\.ko[^\n]*\n)+',
               '  FILES:=\n', b, count=1)
    b = re.sub(r'(?m)^  AUTOLOAD:=\$\(call AutoProbe,bluetooth rfcomm bnep hidp\)\n',
               '', b, count=1)
    s = s[:m.start()] + b + s[m.end():]
    open(p, 'w', encoding='utf-8', newline='').write(s)
PYEOF
	echo "[BT] bluetooth.mk patched (bluetooth block only, built-in CONFIG_BT)"
fi

# ---- 2) 把私有二进制与脚本放进顶层 files/（会被复制进固件 rootfs）----
BT_SRC="$GITHUB_WORKSPACE/Bt"
if [ -d "$BT_SRC" ]; then
	mkdir -p ./files/usr/bin ./files/usr/lib ./files/usr/sbin ./files/etc/init.d \
	         ./files/etc/config ./files/etc/cpcd ./files/etc/bluetooth \
	         ./files/etc/dbus-1/system.d ./files/libexec/rpcd ./files/www/cgi-bin \
	         ./files/www/luci-static/resources/view/efr32 \
	         ./files/www/luci-static/resources/efr32

	# 私有二进制（base64 文本随仓库携带，编译时解码）
	for BIN in cpcd cpc-hci-bridge; do
		if [ -f "$BT_SRC/blobs/${BIN}.b64" ]; then
			base64 -d "$BT_SRC/blobs/${BIN}.b64" > "./files/usr/bin/${BIN}"
			chmod 755 "./files/usr/bin/${BIN}"
			echo "[BT] installed /usr/bin/${BIN}"
		fi
	done
	for LIB in libcpc.so.3 libmbedcrypto.so.16; do
		if [ -f "$BT_SRC/blobs/${LIB}.b64" ]; then
			base64 -d "$BT_SRC/blobs/${LIB}.b64" > "./files/usr/lib/${LIB}"
			chmod 755 "./files/usr/lib/${LIB}"
			echo "[BT] installed /usr/lib/${LIB}"
		fi
	done

	# 文本形式的配置与脚本
	[ -f "$BT_SRC/rootfs/efr32-bt" ]            && install -m 755 "$BT_SRC/rootfs/efr32-bt"            ./files/etc/init.d/efr32-bt
	[ -f "$BT_SRC/rootfs/cpcd.conf" ]           && install -m 644 "$BT_SRC/rootfs/cpcd.conf"           ./files/etc/cpcd/cpcd.conf
	[ -f "$BT_SRC/rootfs/efr32_smarthome" ]     && install -m 644 "$BT_SRC/rootfs/efr32_smarthome"     ./files/etc/config/efr32_smarthome
	[ -f "$BT_SRC/rootfs/efr32-bluetoothd" ]    && install -m 755 "$BT_SRC/rootfs/efr32-bluetoothd"    ./files/etc/init.d/bluetoothd
	[ -f "$BT_SRC/rootfs/dbus-bluetooth.conf" ] && install -m 644 "$BT_SRC/rootfs/dbus-bluetooth.conf" ./files/etc/dbus-1/system.d/bluetooth.conf
	[ -f "$BT_SRC/rootfs/bluetooth-main.conf" ] && install -m 644 "$BT_SRC/rootfs/bluetooth-main.conf" ./files/etc/bluetooth/main.conf
	[ -f "$BT_SRC/rootfs/bluetooth-input.conf" ]&& install -m 644 "$BT_SRC/rootfs/bluetooth-input.conf" ./files/etc/bluetooth/input.conf
	[ -f "$BT_SRC/rootfs/bluetooth-network.conf" ] && install -m 644 "$BT_SRC/rootfs/bluetooth-network.conf" ./files/etc/bluetooth/network.conf
	[ -f "$BT_SRC/rootfs/efr32-smarthome-ctl" ] && install -m 755 "$BT_SRC/rootfs/efr32-smarthome-ctl" ./files/usr/sbin/efr32-smarthome-ctl
	[ -f "$BT_SRC/rootfs/efr32-smarthome-upload" ] && install -m 755 "$BT_SRC/rootfs/efr32-smarthome-upload" ./files/www/cgi-bin/efr32-smarthome-upload
	[ -f "$BT_SRC/rootfs/efr32-toolbox" ]       && install -m 755 "$BT_SRC/rootfs/efr32-toolbox"       ./files/libexec/rpcd/efr32-toolbox
	[ -f "$BT_SRC/rootfs/ha-docker" ]           && install -m 755 "$BT_SRC/rootfs/ha-docker"           ./files/etc/init.d/ha-docker
	[ -f "$BT_SRC/rootfs/dockerd-config" ]      && install -m 644 "$BT_SRC/rootfs/dockerd-config"      ./files/etc/config/dockerd
	[ -f "$BT_SRC/rootfs/ha-prep-disk" ]        && install -m 755 "$BT_SRC/rootfs/ha-prep-disk"        ./files/usr/bin/ha-prep-disk

	# 开机自启：预置 rc.d 链接保证刷完即用。
	# dbus(60) -> efr32-bt(START=60，base-files 会自动生成 S60efr32-bt，勿重复建 S61)
	#           -> bluetoothd(62) 接管；dockerd 自身自启，ha-docker 排在 S96
	mkdir -p ./files/etc/rc.d
	ln -sf ../init.d/dbus       ./files/etc/rc.d/S60dbus
	ln -sf ../init.d/bluetoothd ./files/etc/rc.d/S62bluetoothd
	ln -sf ../init.d/ha-docker  ./files/etc/rc.d/S96ha-docker

	# LuCI：唯一主菜单 + 页面内子页面（非多个主菜单）
	#  luci-app-efr32-smarthome 智能家居中枢（顶部总开关 + 子页签切换）：
	#    总览    ：4 步向导 / 分片离线包上传 / HomeKit 二维码 / 运行仪表盘
	#    蓝牙 5.3：EFR32MG21 链路状态 / 蓝牙开关 / 日志 / 周边扫描（RSSI/服务/厂商）
	#    高级设置：HA 与 Mesh 代理容器控制 / 重新部署切换角色
	# 目录树按 rootfs 绝对路径存放，直接合并进 ./files/
	if [ -d "$BT_SRC/luci-tree" ]; then
		mkdir -p ./files/usr/share/luci/menu.d ./files/usr/share/rpcd/acl.d \
		         ./files/usr/lib/lua/luci/model/cbi \
		         ./files/www/luci-static/resources/view/efr32 \
		         ./files/www/luci-static/resources/efr32
		cp -a "$BT_SRC/luci-tree/." ./files/
		find ./files/usr/share/luci ./files/usr/share/rpcd ./files/usr/lib/lua \
		     ./files/www/luci-static/resources/view/efr32 \
		     ./files/www/luci-static/resources/efr32 \
		     -type d -exec chmod 755 {} + 2>/dev/null || true
		find ./files/usr/share/luci ./files/usr/share/rpcd ./files/usr/lib/lua \
		     ./files/www/luci-static/resources/view/efr32 \
		     ./files/www/luci-static/resources/efr32 \
		     -type f -exec chmod 644 {} + 2>/dev/null || true
		echo "[BT] installed single main menu: luci-app-efr32-smarthome (overview / bt / advanced)"
	fi

	echo "[BT] rootfs payload staged into ./files/"
else
	echo "[BT] WARNING: $BT_SRC not found, skip payload"
fi

# ---- 5) 适配上游 luci-mod-status 模板变更（luci-app-router-tool 003 补丁）----
# 上游 immortalwrt/luci 的 admin_status/index.ut 新增 statusUI = ui;，导致 003 补丁上下文失效
ROUTER_TOOL_PATCH="./package/emortal/luci-app-router-tool/patches/003-align-overview-port-traffic-counters.patch"
STATUS_UT="./feeds/luci/modules/luci-mod-status/ucode/template/admin_status/index.ut"
if [ -f "$ROUTER_TOOL_PATCH" ] && [ -f "${GITHUB_WORKSPACE}/.github/patches/luci-app-router-tool-003.patch" ] && grep -q 'statusUI = ui;' "$STATUS_UT"; then
	cp -f "${GITHUB_WORKSPACE}/.github/patches/luci-app-router-tool-003.patch" "$ROUTER_TOOL_PATCH"
	echo "[BT] patched luci-app-router-tool 003 for updated admin_status/index.ut"
fi
ROUTER_TOOL_PATCH_004="./package/emortal/luci-app-router-tool/patches/004-integrate-wireless-settings.patch"
WIRELESS_JS="./feeds/luci/modules/luci-mod-network/htdocs/luci-static/resources/view/network/wireless.js"
if [ -f "$ROUTER_TOOL_PATCH_004" ] && [ -f "${GITHUB_WORKSPACE}/.github/patches/luci-app-router-tool-004.patch" ] && grep -q 'ui.itemlist(' "$WIRELESS_JS"; then
	cp -f "${GITHUB_WORKSPACE}/.github/patches/luci-app-router-tool-004.patch" "$ROUTER_TOOL_PATCH_004"
	echo "[BT] patched luci-app-router-tool 004 for updated wireless.js (ui.itemlist)"
fi


# ---- 6) eMMC 健康度监测 ----
[ -f "$BT_SRC/rootfs/emmc-toolbox" ] && install -m 755 "$BT_SRC/rootfs/emmc-toolbox" ./files/usr/libexec/rpcd/emmc-toolbox
if [ -f "$BT_SRC/luci-tree/usr/share/luci/menu.d/luci-app-emmc-health.json" ]; then
    install -m 644 "$BT_SRC/luci-tree/usr/share/luci/menu.d/luci-app-emmc-health.json" ./files/usr/share/luci/menu.d/luci-app-emmc-health.json
fi
if [ -f "$BT_SRC/luci-tree/usr/share/rpcd/acl.d/luci-app-emmc-health.json" ]; then
    install -m 644 "$BT_SRC/luci-tree/usr/share/rpcd/acl.d/luci-app-emmc-health.json" ./files/usr/share/rpcd/acl.d/luci-app-emmc-health.json
fi
mkdir -p ./files/www/luci-static/resources/emmc ./files/www/luci-static/resources/view/emmc
if [ -f "$BT_SRC/luci-tree/www/luci-static/resources/emmc/ui.js" ]; then
    install -m 644 "$BT_SRC/luci-tree/www/luci-static/resources/emmc/ui.js" ./files/www/luci-static/resources/emmc/ui.js
fi
if [ -f "$BT_SRC/luci-tree/www/luci-static/resources/view/emmc/health.js" ]; then
    install -m 644 "$BT_SRC/luci-tree/www/luci-static/resources/view/emmc/health.js" ./files/www/luci-static/resources/view/emmc/health.js
fi
echo "[BT] installed emmc-health (eMMC health monitoring)"

echo "== [BT] done =="
