package com.ucampus.companion.automation

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioTrack
import android.os.Build
import android.os.IBinder
import androidx.core.app.NotificationCompat
import com.ucampus.companion.MainActivity
import com.ucampus.companion.R

/**
 * 刷课时前台服务：带常驻通知保持进程为前台优先级，
 * 避免锁屏/息屏进入后台后被系统冻结（冻结时唤醒锁会被禁用，页面活动与计时会中断）。
 */
class HoursService : Service() {
  private var silentTrack: AudioTrack? = null

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onCreate() {
    super.onCreate()
    ensureChannel()
  }

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    val text = intent?.getStringExtra(EXTRA_TEXT).orEmpty().ifBlank { "刷课时运行中" }
    val notification = buildNotification(text)
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      startForeground(
        NOTIF_ID,
        notification,
        ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE or ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK,
      )
    } else {
      startForeground(NOTIF_ID, notification)
    }
    startSilentAudio()
    return START_STICKY
  }

  override fun onDestroy() {
    super.onDestroy()
    stopSilentAudio()
    stopForeground(STOP_FOREGROUND_REMOVE)
  }

  /**
   * 播放一段静音音频轨（音量 0、不申请音频焦点）。
   * 部分国产 ROM（如 vivo 的 GreezeManager）锁屏后会冻结所有“非播放中”应用，
   * 保持音频播放活动可避免进程被冻结，从而锁屏期间仍能继续刷课时。
   */
  private fun startSilentAudio() {
    if (silentTrack != null) return
    runCatching {
      val sampleRate = 8000
      val minBytes = AudioTrack.getMinBufferSize(
        sampleRate,
        AudioFormat.CHANNEL_OUT_MONO,
        AudioFormat.ENCODING_PCM_16BIT,
      ).coerceAtLeast(1600)
      val bytes = minBytes.coerceAtMost(16000)
      val track = AudioTrack.Builder()
        .setAudioAttributes(
          AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_MEDIA)
            .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
            .build(),
        )
        .setAudioFormat(
          AudioFormat.Builder()
            .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
            .setSampleRate(sampleRate)
            .setChannelMask(AudioFormat.CHANNEL_OUT_MONO)
            .build(),
        )
        .setBufferSizeInBytes(bytes)
        .setTransferMode(AudioTrack.MODE_STATIC)
        .build()
      val silence = ShortArray(bytes / 2)
      track.write(silence, 0, silence.size)
      track.setLoopPoints(0, silence.size, -1)
      track.setVolume(0f)
      track.play()
      silentTrack = track
    }
  }

  private fun stopSilentAudio() {
    runCatching {
      silentTrack?.stop()
      silentTrack?.release()
    }
    silentTrack = null
  }

  private fun ensureChannel() {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      val channel = NotificationChannel(CHANNEL_ID, "刷课时", NotificationManager.IMPORTANCE_LOW).apply {
        description = "刷课时运行期间的常驻通知"
        setShowBadge(false)
      }
      getSystemService(NotificationManager::class.java)?.createNotificationChannel(channel)
    }
  }

  private fun buildNotification(text: String): Notification {
    val intent = Intent(this, MainActivity::class.java)
    val pending = PendingIntent.getActivity(
      this,
      0,
      intent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
    )
    return NotificationCompat.Builder(this, CHANNEL_ID)
      .setSmallIcon(R.mipmap.ic_launcher)
      .setContentTitle("U校园学习助手")
      .setContentText(text)
      .setOngoing(true)
      .setOnlyAlertOnce(true)
      .setContentIntent(pending)
      .build()
  }

  companion object {
    private const val CHANNEL_ID = "hours_running"
    private const val NOTIF_ID = 1001
    private const val EXTRA_TEXT = "text"

    fun start(context: Context, text: String) {
      runCatching {
        val app = context.applicationContext
        val intent = Intent(app, HoursService::class.java).putExtra(EXTRA_TEXT, text)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
          app.startForegroundService(intent)
        } else {
          app.startService(intent)
        }
      }
    }

    fun update(context: Context, text: String) {
      runCatching {
        val app = context.applicationContext
        app.startService(Intent(app, HoursService::class.java).putExtra(EXTRA_TEXT, text))
      }
    }

    fun stop(context: Context) {
      runCatching {
        val app = context.applicationContext
        app.stopService(Intent(app, HoursService::class.java))
      }
    }
  }
}
